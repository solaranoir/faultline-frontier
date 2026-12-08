from collections.abc import Callable
from typing import Any

RETRYABLE = (ConnectionError, TimeoutError)


def backoff_delay(attempt: int, base: float, cap: float, rand: Callable[[], float]) -> float:
    ceiling = cap
    if attempt < 64:
        ceiling = min(cap, base * 2**attempt)
    return rand() * ceiling


def call_with_retry(
    operation: Callable[[], Any],
    *,
    max_attempts: int,
    base: float,
    cap: float,
    sleep: Callable[[float], None],
    rand: Callable[[], float],
) -> Any:
    for attempt in range(max_attempts):
        try:
            return operation()
        except RETRYABLE:
            if attempt == max_attempts - 1:
                raise
            sleep(backoff_delay(attempt, base, cap, rand))
