import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


async def call_with_timeout(
    operation: Callable[[], Awaitable[Any]],
    seconds: float,
    fallback: Any = None,
) -> Any:
    """Await operation() for at most `seconds`.

    Return its result if it finishes in time. If it times out, cancel it
    and return `fallback`. Let every other exception reach the caller,
    and never swallow the caller's own cancellation.
    """
    pass
