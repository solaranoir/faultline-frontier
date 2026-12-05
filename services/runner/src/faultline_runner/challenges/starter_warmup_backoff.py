from collections.abc import Callable
from typing import Any

RETRYABLE = (ConnectionError, TimeoutError)


def backoff_delay(attempt: int, base: float, cap: float, rand: Callable[[], float]) -> float:
    """Delay before retry number `attempt` (0 for the first retry).

    Capped exponential backoff with full jitter:
    rand() * min(cap, base * 2**attempt), where rand() is in [0, 1).
    """
    pass


def call_with_retry(
    operation: Callable[[], Any],
    *,
    max_attempts: int,
    base: float,
    cap: float,
    sleep: Callable[[float], None],
    rand: Callable[[], float],
) -> Any:
    """Call operation() up to max_attempts times in total.

    Retry only RETRYABLE errors, calling sleep(backoff_delay(...)) before
    each retry. Re-raise the last error when attempts run out. Any other
    exception goes straight to the caller, with no retry and no sleep.
    """
    pass
