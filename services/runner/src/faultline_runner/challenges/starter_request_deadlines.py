import asyncio
import time
from collections.abc import Awaitable, Callable
from typing import Any

RETRYABLE = (ConnectionError, TimeoutError)


class Deadline:
    """An absolute cutoff for one request, measured on a monotonic clock."""

    def __init__(self, budget: float, *, clock: Callable[[], float] = time.monotonic) -> None:
        """Start the budget now: the cutoff is clock() + budget, recorded once.

        budget is in seconds. Raise ValueError if it is not greater than 0.
        Keep clock: remaining() must read the same clock.
        """
        pass

    def remaining(self) -> float:
        """Seconds left before the cutoff. Never negative."""
        pass

    def expired(self) -> bool:
        """True once no time is left."""
        pass


async def call_within(
    deadline: Deadline,
    operation: Callable[[], Awaitable[Any]],
    *,
    timeout: float,
) -> Any:
    """Await operation() for at most min(timeout, deadline.remaining()) seconds.

    - If the deadline has already expired, raise TimeoutError without
      calling operation().
    - If time runs out, operation() is cancelled and TimeoutError reaches
      the caller.
    - Any other exception, and the caller's own cancellation, propagate
      unchanged.
    """
    pass


async def retry_within(
    deadline: Deadline,
    operation: Callable[[], Awaitable[Any]],
    *,
    attempts: int,
    timeout: float,
) -> Any:
    """Call operation() through call_within(), retrying RETRYABLE failures.

    - attempts is the total number of calls; raise ValueError if it is < 1.
    - Never start an attempt once the deadline has expired: raise
      TimeoutError instead.
    - When attempts run out, re-raise the last failure.
    - Any other exception, and cancellation, propagate at once.
    """
    pass
