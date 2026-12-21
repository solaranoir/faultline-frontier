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
    if max_attempts < 1:
        raise ValueError("max_attempts must be at least 1")
    if base_delay < 0:
        raise ValueError("base_delay must not be negative")
    if max_delay < base_delay:
        raise ValueError("max_delay must be at least base_delay")
    for attempt in range(max_attempts):
        try:
            return await check()
        except RETRYABLE:
            if attempt == max_attempts - 1:
                return False
            ceiling = min(max_delay, base_delay * 2.0 ** min(attempt, 1000))
            await sleep(jitter() * ceiling)
    return False
