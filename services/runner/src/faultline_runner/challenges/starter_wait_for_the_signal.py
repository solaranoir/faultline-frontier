"""Wait for the Signal: a replica health board on asyncio.Condition (issue 334)."""
import asyncio


class HealthBoard:
    def __init__(self) -> None:
        lock = asyncio.Lock()
        self.changed = asyncio.Condition(lock)   # health changed: wakes waiters
        self.checked = asyncio.Condition(lock)   # a waiter checked its predicate: wakes observers
        self.checks = 0
        self.waiting = 0
        # TODO: track healthy replicas by name.

    @property
    def healthy(self) -> frozenset[str]:
        raise NotImplementedError

    async def mark_healthy(self, name: str) -> None:
        raise NotImplementedError

    async def mark_unhealthy(self, name: str) -> None:
        raise NotImplementedError

    async def wait_for_quorum(self, needed: int, timeout: float) -> frozenset[str]:
        raise NotImplementedError

    async def wait_until_healthy(self, name: str, timeout: float) -> frozenset[str]:
        raise NotImplementedError
