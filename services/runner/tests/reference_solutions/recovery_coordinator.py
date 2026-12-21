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
    for attempt in range(max_attempts):
        try:
            return await service.check_health()
        except RETRYABLE:
            if attempt == max_attempts - 1:
                return False
            await sleep(min(max_delay, base_delay * 2.0 ** min(attempt, 1000)))
    return False


async def check_all(
    services: dict[str, HealthChecker],
    *,
    max_attempts: int = 3,
    base_delay: float = 0.1,
    max_delay: float = 1.0,
    sleep: Sleep = asyncio.sleep,
) -> dict[str, bool]:
    settings = {
        "max_attempts": max_attempts,
        "base_delay": base_delay,
        "max_delay": max_delay,
        "sleep": sleep,
    }
    async with asyncio.TaskGroup() as group:
        tasks = {
            name: group.create_task(check_with_retry(service, **settings))
            for name, service in services.items()
        }
    return {name: task.result() for name, task in tasks.items()}
