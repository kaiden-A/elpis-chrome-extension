from __future__ import annotations

import json
from collections.abc import AsyncIterator

from ..config import SERVER_DIR, Settings
from ..schemas import ChatRequest
from .context import format_page_context

SYSTEM_PROMPT = (SERVER_DIR / "app" / "prompts" / "system.md").read_text(encoding="utf-8").strip()


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


MODE_HINTS = {
    "quiz": (
        "The user wants a quiz. Use the Quiz component. Ask 5 grounded "
        "multiple-choice questions by default (max 12), with 2-6 options, "
        "exactly one correctIndex, and a one-sentence explanation each."
    ),
    "analyze": (
        "The user wants analysis. Use Chart for trends, DataTable for exact "
        "values and MetricCard for 1-4 key numbers. State the data you are "
        "using, keep numbers traceable to the supplied data, and call out "
        "assumptions."
    ),
    "plan": (
        "The user wants a plan. Use Checklist for tasks and Timeline for an "
        "ordered sequence. Keep it realistic and call out dependencies."
    ),
    "answer": "Answer the user's question directly and concisely.",
}


def build_system_prompt(
    request: ChatRequest,
    settings: Settings,
    *,
    a2ui_snippet: str | None = None,
) -> str:
    system = SYSTEM_PROMPT
    if a2ui_snippet:
        system += (
            "\n\n# Generative interface format\n"
            "When an interface would help, follow these format instructions "
            "exactly. The renderer will reject components or fields outside "
            "the catalog.\n\n" + a2ui_snippet
        )
    hint = MODE_HINTS.get(request.mode)
    if hint:
        system += "\n\nMode: " + hint
    if request.page is not None:
        system += "\n\n" + format_page_context(request.page, settings.max_page_chars)
    return system


def build_messages(
    request: ChatRequest,
    settings: Settings,
    *,
    a2ui_snippet: str | None = None,
) -> list[dict[str, str]]:
    system = build_system_prompt(request, settings, a2ui_snippet=a2ui_snippet)

    history = request.history[-settings.max_history_messages :]
    trimmed: list[dict[str, str]] = []
    total = 0
    for message in reversed(history):
        content = message.content[: settings.max_message_chars]
        if total + len(content) > settings.max_history_chars:
            break
        total += len(content)
        trimmed.append({"role": message.role, "content": content})
    trimmed.reverse()

    return [
        {"role": "system", "content": system},
        *trimmed,
        {"role": "user", "content": request.message[: settings.max_message_chars]},
    ]


async def heartbeat[T](
    stream: AsyncIterator[T],
    *,
    interval: float = 15.0,
) -> AsyncIterator[T | None]:
    """Yield stream items, or None when the upstream is quiet for `interval`.

    A heartbeat must never cancel the upstream iterator. Waiting for the next
    item in a separate task keeps it pending across quiet periods, so a model
    that spends 30 seconds reasoning before its first token is not disconnected.
    """
    import asyncio

    iterator = stream.__aiter__()
    pending: asyncio.Task[T] | None = None
    try:
        while True:
            if pending is None:
                pending = asyncio.ensure_future(anext(iterator))
            done, _ = await asyncio.wait({pending}, timeout=interval)
            if not done:
                yield None
                continue
            try:
                item = pending.result()
            except StopAsyncIteration:
                return
            finally:
                pending = None
            yield item
    finally:
        if pending is not None:
            pending.cancel()
