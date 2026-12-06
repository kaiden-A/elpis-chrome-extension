from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator

from app.services.chat import heartbeat


async def test_heartbeat_does_not_cancel_a_slow_stream() -> None:
    async def slow() -> AsyncIterator[str]:
        await asyncio.sleep(0.06)
        yield "first token"

    items = [item async for item in heartbeat(slow(), interval=0.01)]
    # The quiet periods produce heartbeats, but the slow generator must still
    # reach its first token instead of being cancelled by wait_for.
    assert items[-1] == "first token"
    assert None in items
