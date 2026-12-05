from __future__ import annotations

import asyncio
import time
from collections import defaultdict, deque
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import HTTPException, status


class RateLimiter:
    """Small in-memory sliding window, per principal."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int) -> None:
        now = time.monotonic()
        window = now - 60.0
        hits = self._hits[key]
        while hits and hits[0] < window:
            hits.popleft()
        if len(hits) >= limit:
            retry_after = max(1, int(60 - (now - hits[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        hits.append(now)


class ConcurrencyGate:
    """Caps simultaneous streams per principal."""

    def __init__(self) -> None:
        self._counts: dict[str, int] = defaultdict(int)
        self._lock = asyncio.Lock()

    @asynccontextmanager
    async def slot(self, key: str, max_streams: int) -> AsyncIterator[None]:
        async with self._lock:
            if self._counts[key] >= max_streams:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Another answer is still streaming. Stop it or wait.",
                )
            self._counts[key] += 1
        try:
            yield
        finally:
            async with self._lock:
                self._counts[key] = max(0, self._counts[key] - 1)


rate_limiter = RateLimiter()
concurrency_gate = ConcurrencyGate()
