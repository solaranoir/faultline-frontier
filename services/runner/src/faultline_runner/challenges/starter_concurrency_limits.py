import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


class ConcurrencyLimit:
    """Let at most `limit` operations run at once; the rest wait their turn.

    One instance is shared by every caller that uses the same dependency.
    """

    def __init__(self, limit: int) -> None:
        """Raise ValueError if limit < 1.

        Set up one asyncio.Semaphore(limit) and three counters, all 0:
        - active:  operations running now (holding a permit);
        - waiting: operations queued for a permit;
        - peak:    the highest value active has reached.
        """
        pass

    async def run(self, operation: Callable[[], Awaitable[Any]]) -> Any:
        """Wait for a permit, run operation(), and return its result.

        Count the call in `waiting` while it queues and in `active` (and
        `peak`) while it runs. Whatever happens (success, an exception, or
        cancellation while queued or while running), the counters must
        come back down and the permit must be released. Exceptions and
        cancellation reach the caller unchanged.
        """
        pass
