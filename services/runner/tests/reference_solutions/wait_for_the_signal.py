"""Wait for the Signal: a replica health board on asyncio.Condition (issue 334)."""

import asyncio
from collections.abc import Callable


class HealthBoard:
    def __init__(self) -> None:
        lock = asyncio.Lock()
        self.changed = asyncio.Condition(lock)  # health changed: wakes waiters
        self.checked = asyncio.Condition(lock)  # a waiter checked its predicate: wakes observers
        self._healthy: set[str] = set()
        self.checks = 0
        self.waiting = 0

    @property
    def healthy(self) -> frozenset[str]:
        return frozenset(self._healthy)

    @staticmethod
    def _name(name: str) -> None:
        if type(name) is not str or not name:
            raise ValueError("a replica name is a non-empty string")

    async def mark_healthy(self, name: str) -> None:
        self._name(name)
        async with self.changed:
            if name not in self._healthy:
                self._healthy.add(name)
                self.changed.notify_all()

    async def mark_unhealthy(self, name: str) -> None:
        self._name(name)
        async with self.changed:
            self._healthy.discard(name)  # can't satisfy an "at least" or "is healthy" wait

    async def _wait(self, ready: Callable[[], bool], timeout: float) -> frozenset[str]:
        if timeout < 0:
            raise ValueError("timeout must not be negative")

        def check() -> bool:  # runs with the lock held
            self.checks += 1
            self.checked.notify_all()
            return ready()

        async with asyncio.timeout(timeout):
            async with self.changed:
                self.waiting += 1
                try:
                    await self.changed.wait_for(check)
                    return frozenset(self._healthy)
                finally:
                    self.waiting -= 1  # the lock is held again here, even on cancel

    async def wait_for_quorum(self, needed: int, timeout: float) -> frozenset[str]:
        if type(needed) is not int or needed < 1:
            raise ValueError("needed must be an int of at least 1")
        return await self._wait(lambda: len(self._healthy) >= needed, timeout)

    async def wait_until_healthy(self, name: str, timeout: float) -> frozenset[str]:
        self._name(name)
        return await self._wait(lambda: name in self._healthy, timeout)
