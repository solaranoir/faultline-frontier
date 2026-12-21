import asyncio
import random
from collections.abc import Awaitable, Callable

RETRYABLE = (ConnectionError, TimeoutError)


async def check_with_retry(
    check: Callable[[], Awaitable[bool]],
    *,
    max_attempts: int = 3,
    base_delay: float = 0.1,
    max_delay: float = 2.0,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    jitter: Callable[[], float] = random.random,
) -> bool:
    """Ask check() whether a dependency is healthy, retrying transient failures.

    - max_attempts is the total number of calls, including the first.
    - check() returns True or False: that is the answer; return it at once.
    - A RETRYABLE error: wait, then try again. Before retry n (n = 0 for
      the first retry) await sleep(jitter() * min(max_delay, base_delay * 2**n)).
    - When attempts run out, return False. Never sleep after the last attempt.
    - Any other exception goes straight to the caller: no retry, no sleep.
    - Invalid settings raise ValueError before check() is called:
      max_attempts < 1, base_delay < 0, or max_delay < base_delay.
    """
    pass
