import asyncio
from collections.abc import Awaitable, Callable

EXPECTED = (ConnectionError, TimeoutError)


async def _one(check: Callable[[], Awaitable[bool]]) -> bool:
    try:
        return await check()
    except EXPECTED:
        return False


async def check_all(checks: dict[str, Callable[[], Awaitable[bool]]]) -> dict[str, bool]:
    async with asyncio.TaskGroup() as group:
        tasks = {name: group.create_task(_one(check)) for name, check in checks.items()}
    return {name: task.result() for name, task in tasks.items()}
