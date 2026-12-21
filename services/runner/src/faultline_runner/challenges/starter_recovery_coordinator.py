import asyncio
from collections.abc import Awaitable, Callable
from typing import Protocol

RETRYABLE = (ConnectionError, TimeoutError)
Sleep = Callable[[float], Awaitable[None]]


class HealthChecker(Protocol):
    async def check_health(self) -> bool: ...


async def check_with_retry(
    service: HealthChecker,
    *,
    max_attempts: int = 3,
    base_delay: float = 0.1,
    max_delay: float = 1.0,
    sleep: Sleep = asyncio.sleep,
) -> bool:
    """Ask one service, retrying RETRYABLE errors with capped backoff.

    - True or False from check_health() is the answer: return it at once.
    - Before retry n (n = 0 first) await sleep(min(max_delay, base_delay * 2**n)).
    - When attempts run out, return False; never sleep after the last attempt.
    - Any other exception, and cancellation, propagates.
    """
    # TODO: Retry transient ConnectionError and TimeoutError with bounded backoff.
    raise NotImplementedError


async def check_all(
    services: dict[str, HealthChecker],
    *,
    max_attempts: int = 3,
    base_delay: float = 0.1,
    max_delay: float = 1.0,
    sleep: Sleep = asyncio.sleep,
) -> dict[str, bool]:
    """Check every service at once with check_with_retry, in a TaskGroup.

    Return {name: healthy}. An unexpected exception cancels the other checks
    and reaches the caller in an ExceptionGroup; cancellation propagates.
    """
    # TODO: Use asyncio.TaskGroup for concurrent checks.
    raise NotImplementedError
