from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from typing import Annotated

from a2ui.core import A2uiError
from a2ui.parser import A2uiPart, ErrorPart, TextPart
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse

from ..auth import Principal, require_principal
from ..config import Settings, get_settings
from ..schemas import ActionRequest, ChatRequest
from ..services.a2ui import (
    A2uiConfigError,
    A2uiRuntime,
    describe_error,
    get_runtime,
    serialize_messages,
)
from ..services.chat import build_messages, heartbeat, sse
from ..services.elpis import ElpisError, stream_chat
from ..services.limits import concurrency_gate, rate_limiter

log = logging.getLogger(__name__)
router = APIRouter(prefix="/v1", tags=["chat"])

STREAM_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}

UI_HINTS = (
    "quiz",
    "test me",
    "flashcard",
    "chart",
    "graph",
    "plot",
    "table",
    "analy",
    "compare",
    "dashboard",
    "metric",
    "plan",
    "checklist",
    "timeline",
    "steps",
)


def _needs_ui(request: ChatRequest) -> bool:
    if request.mode in {"quiz", "analyze", "plan"}:
        return True
    text = request.message.lower()
    return any(hint in text for hint in UI_HINTS)


def _check_message_size(request: ChatRequest, settings: Settings) -> None:
    if len(request.message) > settings.max_message_chars:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Message is longer than {settings.max_message_chars} characters.",
        )
    if len(request.history) > settings.max_history_messages * 4:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Too much conversation history.",
        )


def _runtime(settings: Settings) -> A2uiRuntime:
    try:
        return get_runtime(settings)
    except Exception as exc:  # noqa: BLE001 - a bad catalog must fail this request, not the app
        log.exception("Could not load the A2UI catalog")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The A2UI catalog could not be loaded.",
        ) from exc


async def _stream_turn(
    *,
    http_request: Request,
    principal: Principal,
    settings: Settings,
    messages: list[dict[str, str]],
    meta: dict,
    runtime: A2uiRuntime | None,
    renderer_capabilities: dict | None,
) -> StreamingResponse:
    processor = None
    if runtime is not None:
        try:
            processor = runtime.create_processor(renderer_capabilities)
        except A2uiConfigError as exc:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    async def events():
        started = time.monotonic()
        usage: dict | None = None
        surface_map: dict[str, str] = {}
        a2ui_stream = None
        a2ui_broken = False
        saw_text = False
        saw_ui = False
        saw_ui_error = False

        def parts_to_events(parts) -> list[str]:
            nonlocal saw_text, saw_ui, saw_ui_error
            out: list[str] = []
            for part in parts:
                if isinstance(part, TextPart):
                    if part.text:
                        saw_text = True
                        out.append(sse("text", {"delta": part.text}))
                elif isinstance(part, A2uiPart):
                    for message in serialize_messages(part.a2ui, surface_map=surface_map):
                        saw_ui = True
                        out.append(sse("a2ui", message))
                elif isinstance(part, ErrorPart):
                    saw_ui_error = True
                    log.warning("A2UI block rejected: %s", part.error)
                    out.append(
                        sse(
                            "ui_error",
                            {
                                "code": "A2UI_VALIDATION",
                                "message": describe_error(part.error),
                                "retryable": True,
                            },
                        )
                    )
            return out

        async def run_attempt(max_tokens: int):
            nonlocal usage, a2ui_stream, a2ui_broken, saw_text, saw_ui, saw_ui_error
            a2ui_stream = (
                processor.open_stream(after_rejected_block="continue") if processor else None
            )
            a2ui_broken = False
            saw_text = False
            saw_ui = False
            saw_ui_error = False

            async for delta in heartbeat(
                stream_chat(settings, messages, max_tokens=max_tokens),
                interval=15.0,
            ):
                if await http_request.is_disconnected():
                    return
                if delta is None:
                    yield ": ping\n\n"
                    continue
                if delta.usage:
                    usage = delta.usage
                if not delta.text:
                    continue
                if a2ui_stream is None:
                    saw_text = True
                    yield sse("text", {"delta": delta.text})
                    continue
                if a2ui_broken:
                    saw_text = True
                    yield sse("text", {"delta": delta.text})
                    continue
                try:
                    for event in parts_to_events(a2ui_stream.feed(delta.text)):
                        yield event
                except A2uiError as exc:
                    log.warning("A2UI stream stopped: %s", exc)
                    a2ui_broken = True
                    saw_ui_error = True
                    yield sse(
                        "ui_error",
                        {
                            "code": "A2UI_STREAM",
                            "message": describe_error(exc),
                            "retryable": True,
                        },
                    )

            if a2ui_stream is not None and not a2ui_broken:
                try:
                    for event in parts_to_events(a2ui_stream.close()):
                        yield event
                except A2uiError as exc:
                    log.warning("A2UI stream close failed: %s", exc)
                    saw_ui_error = True
                    yield sse(
                        "ui_error",
                        {
                            "code": "A2UI_STREAM",
                            "message": describe_error(exc),
                            "retryable": True,
                        },
                    )

        async with concurrency_gate.slot(principal.id, settings.max_concurrent_streams):
            yield sse(
                "meta",
                {
                    **meta,
                    "catalogId": runtime.catalog_id if runtime else settings.catalog_id,
                    "a2ui": runtime is not None,
                },
            )
            try:
                first_budget = settings.max_output_tokens
                retry_budget = max(32_768, first_budget * 2)
                for attempt, budget in enumerate((first_budget, retry_budget)):
                    async for event in run_attempt(budget):
                        yield event
                    if saw_text or saw_ui or saw_ui_error:
                        break
                    if attempt == 0:
                        log.warning(
                            "Elpis returned no content for %s with %s output tokens; "
                            "retrying with %s",
                            meta.get("messageId"),
                            budget,
                            retry_budget,
                        )
                        continue
                    log.warning(
                        "Elpis returned only reasoning for %s after a retry",
                        meta.get("messageId"),
                    )
                    yield sse(
                        "error",
                        {
                            "code": "ELPIS_EMPTY",
                            "message": (
                                "Elpis used the whole response on internal reasoning. "
                                "Try again, or raise MAX_OUTPUT_TOKENS."
                            ),
                            "retryable": True,
                        },
                    )

                yield sse(
                    "done",
                    {
                        "elapsedMs": int((time.monotonic() - started) * 1000),
                        "usage": usage,
                    },
                )
            except asyncio.CancelledError:
                raise
            except ElpisError as exc:
                log.warning("Elpis chat failed: %s", exc)
                if exc.status_code == 401:
                    message = "Elpis rejected the server's API key. Check ELPIS_AGENT_API_KEY."
                elif exc.status_code == 429:
                    message = "Elpis is rate-limiting requests. Try again shortly."
                else:
                    message = "Elpis is not reachable right now."
                yield sse(
                    "error",
                    {
                        "code": "ELPIS_UNAVAILABLE",
                        "message": message,
                        "retryable": True,
                    },
                )
            except Exception:
                log.exception("Chat stream failed")
                yield sse(
                    "error",
                    {
                        "code": "STREAM_FAILED",
                        "message": "The answer was interrupted.",
                        "retryable": True,
                    },
                )

    return StreamingResponse(events(), media_type="text/event-stream", headers=STREAM_HEADERS)


@router.post("/chat")
async def chat(
    payload: ChatRequest,
    http_request: Request,
    principal: Annotated[Principal, Depends(require_principal)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse:
    if not settings.elpis_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Elpis is not configured. Set ELPIS_AGENT_ID and ELPIS_AGENT_API_KEY.",
        )
    _check_message_size(payload, settings)
    rate_limiter.check(principal.id, settings.requests_per_minute)
    needs_ui = _needs_ui(payload)
    runtime = _runtime(settings) if needs_ui else None

    if not payload.conversationId:
        payload = payload.model_copy(update={"conversationId": f"conv_{uuid.uuid4().hex}"})
    if not payload.messageId:
        payload = payload.model_copy(update={"messageId": f"msg_{uuid.uuid4().hex}"})

    messages = build_messages(
        payload,
        settings,
        a2ui_snippet=runtime.prompt_snippet if runtime else None,
    )
    meta = {
        "conversationId": payload.conversationId,
        "messageId": payload.messageId,
        "mode": payload.mode,
    }
    return await _stream_turn(
        http_request=http_request,
        principal=principal,
        settings=settings,
        messages=messages,
        meta=meta,
        runtime=runtime,
        renderer_capabilities=payload.rendererCapabilities,
    )


@router.post("/actions")
async def action(
    payload: ActionRequest,
    http_request: Request,
    principal: Annotated[Principal, Depends(require_principal)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse:
    if not settings.elpis_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Elpis is not configured.",
        )
    rate_limiter.check(principal.id, settings.requests_per_minute)
    runtime = _runtime(settings)

    action_text = json.dumps(payload.action, ensure_ascii=False)[:6000]
    chat_payload = ChatRequest(
        conversationId=payload.conversationId,
        messageId=f"act_{uuid.uuid4().hex}",
        message=(
            "The user interacted with the interface. "
            f"Action: {action_text}. Respond to the action and continue helping. "
            "Create a new surface for the response; do not update an existing one."
        ),
        mode="answer",
        history=payload.history,
        page=payload.page,
        rendererCapabilities=payload.rendererCapabilities,
    )
    meta = {
        "conversationId": chat_payload.conversationId,
        "messageId": chat_payload.messageId,
        "mode": "action",
        "sourceSurfaceId": payload.surfaceId,
    }
    return await _stream_turn(
        http_request=http_request,
        principal=principal,
        settings=settings,
        messages=build_messages(chat_payload, settings, a2ui_snippet=runtime.prompt_snippet),
        meta=meta,
        runtime=runtime,
        renderer_capabilities=payload.rendererCapabilities,
    )
