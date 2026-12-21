import asyncio
import time
from collections.abc import Awaitable, Callable
from typing import Any

RETRYABLE = (ConnectionError, TimeoutError)


class Deadline:
    """An absolute cutoff for one request, measured on a monotonic clock."""

    def __init__(self, budget: float, *, clock: Callable[[], float] = time.monotonic) -> None:
        if not budget > 0:
            raise ValueError("budget must be greater than 0")
        self._clock = clock
        self._cutoff = clock() + budget

    def remaining(self) -> float:
        return max(0.0, self._cutoff - self._clock())

    def expired(self) -> bool:
        return self.remaining() <= 0


async def call_within(
    deadline: Deadline,
    operation: Callable[[], Awaitable[Any]],
    *,
    timeout: float,
) -> Any:
    if deadline.expired():
        raise TimeoutError("deadline expired before the call started")
    async with asyncio.timeout(min(timeout, deadline.remaining())):
        return await operation()


async def retry_within(
    deadline: Deadline,
    operation: Callable[[], Awaitable[Any]],
    *,
    attempts: int,
    timeout: float,
) -> Any:
    if attempts < 1:
        raise ValueError("attempts must be at least 1")
    for attempt in range(attempts):
        if deadline.expired():
            raise TimeoutError("deadline expired; no further attempts")
        try:
            return await call_within(deadline, operation, timeout=timeout)
        except RETRYABLE:
            if attempt == attempts - 1:
                raise
    raise AssertionError("unreachable")
