import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


class ConcurrencyLimit:
    def __init__(self, limit: int) -> None:
        if limit < 1:
            raise ValueError("limit must be at least 1")
        self._semaphore = asyncio.Semaphore(limit)
        self.active = 0
        self.waiting = 0
        self.peak = 0

    async def run(self, operation: Callable[[], Awaitable[Any]]) -> Any:
        self.waiting += 1
        try:
            await self._semaphore.acquire()
        finally:
            self.waiting -= 1
        try:
            self.active += 1
            self.peak = max(self.peak, self.active)
            return await operation()
        finally:
            self.active -= 1
            self._semaphore.release()
