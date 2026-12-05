import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


async def call_with_timeout(
    operation: Callable[[], Awaitable[Any]],
    seconds: float,
    fallback: Any = None,
) -> Any:
    try:
        return await asyncio.wait_for(operation(), timeout=seconds)
    except TimeoutError:
        return fallback
