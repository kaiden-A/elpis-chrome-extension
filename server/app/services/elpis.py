from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any

import httpx

from ..config import Settings

log = logging.getLogger(__name__)

MAX_ERROR_BODY = 2000


class ElpisError(RuntimeError):
    """A failure calling the Elpis Agents API."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass
class ElpisDelta:
    text: str = ""
    reasoning: str = ""
    usage: dict[str, Any] | None = None


def _content_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            part.get("text", "")
            for part in content
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        )
    return ""


def _delta_text(data: Any) -> str:
    if not isinstance(data, dict):
        return ""
    choices = data.get("choices")
    if not isinstance(choices, list) or not choices:
        return ""
    first = choices[0]
    if not isinstance(first, dict):
        return ""
    for key in ("delta", "message"):
        part = first.get(key)
        if isinstance(part, dict):
            text = _content_text(part.get("content"))
            if text:
                return text
    return ""


def _delta_reasoning(data: Any) -> str:
    if not isinstance(data, dict):
        return ""
    choices = data.get("choices")
    if not isinstance(choices, list) or not choices:
        return ""
    first = choices[0]
    if not isinstance(first, dict):
        return ""
    part = first.get("delta")
    if not isinstance(part, dict):
        return ""
    reasoning = part.get("reasoning")
    return reasoning if isinstance(reasoning, str) else ""


async def stream_chat(
    settings: Settings,
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.3,
    max_tokens: int | None = None,
) -> AsyncIterator[ElpisDelta]:
    """Stream Elpis chat-completion deltas.

    The Agents API is OpenAI-compatible: POST {base}/chat/completions with the
    agent id in `model`. Text is yielded as it arrives; usage is yielded when
    the upstream sends it.
    """
    if not settings.elpis_configured:
        raise ElpisError("Elpis is not configured on the server.")

    body = {
        "model": settings.elpis_agent_id,
        "messages": messages,
        "stream": True,
        "temperature": temperature,
        "max_tokens": max_tokens or settings.max_output_tokens,
    }
    headers = {
        "Authorization": f"Bearer {settings.elpis_agent_api_key}",
        "Content-Type": "application/json",
        "Accept": "text/event-stream",
    }
    timeout = httpx.Timeout(settings.elpis_timeout_seconds, connect=10.0)
    endpoint = f"{settings.elpis_base_url}/chat/completions"

    async with (
        httpx.AsyncClient(timeout=timeout) as client,
        client.stream("POST", endpoint, json=body, headers=headers) as response,
    ):
        if response.status_code >= 400:
            raw = (await response.aread()).decode("utf-8", "replace")[:MAX_ERROR_BODY]
            log.warning("Elpis returned %s: %s", response.status_code, raw)
            raise ElpisError("Elpis did not answer.", status_code=response.status_code)

        content_type = response.headers.get("content-type", "")
        if "text/event-stream" not in content_type:
            # Some deployments answer a streaming request with one JSON body.
            raw = (await response.aread()).decode("utf-8", "replace")
            try:
                data = json.loads(raw)
            except ValueError as exc:
                raise ElpisError("Elpis returned an unreadable response.") from exc
            text = _delta_text(data)
            if text:
                yield ElpisDelta(text=text)
            usage = data.get("usage") if isinstance(data, dict) else None
            if isinstance(usage, dict):
                yield ElpisDelta(usage=usage)
            return

        async for line in response.aiter_lines():
            if not line.startswith("data:"):
                continue
            payload = line[5:].strip()
            if not payload or payload == "[DONE]":
                continue
            try:
                data = json.loads(payload)
            except ValueError:
                continue
            text = _delta_text(data)
            reasoning = _delta_reasoning(data)
            usage = data.get("usage") if isinstance(data, dict) else None
            if text or reasoning or isinstance(usage, dict):
                yield ElpisDelta(
                    text=text,
                    reasoning=reasoning,
                    usage=usage if isinstance(usage, dict) else None,
                )
