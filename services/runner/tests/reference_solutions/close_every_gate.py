"""Close Every Gate: dynamic async resources with AsyncExitStack (issue 324).

opener(name) returns an async context manager for one gate; entering it opens
the gate. Which gates, and how many, is only known at runtime.
"""

import asyncio  # noqa: F401
from collections.abc import Awaitable, Callable, Sequence
from contextlib import AbstractAsyncContextManager, AsyncExitStack
from typing import Any

Opener = Callable[[str], AbstractAsyncContextManager[Any]]


def _check(names: Sequence[str]) -> list[str]:
    names = list(names)
    if any(not isinstance(name, str) or not name for name in names):
        raise ValueError("gate names must be non-empty strings")
    if len(set(names)) != len(names):
        raise ValueError("gate names must be unique")
    return names


async def open_gates(names: Sequence[str], opener: Opener) -> tuple[dict[str, Any], AsyncExitStack]:
    """Open every gate, in order, and hand the caller a stack that now owns them.

    If one fails to open, the gates already open are closed (newest first) and the
    error propagates; the caller never receives a half-open set.
    """
    names = _check(names)
    async with AsyncExitStack() as stack:
        gates = {}
        for name in names:
            gates[name] = await stack.enter_async_context(opener(name))
        return gates, stack.pop_all()


async def patrol(
    names: Sequence[str],
    opener: Opener,
    work: Callable[[dict[str, Any]], Awaitable[Any]],
    audit: Callable[[], Awaitable[None]],
) -> Any:
    """Open the gates, run work(gates), close everything, then await audit() last.

    Every exit path closes every gate that opened, newest first: success, a gate that
    fails to open, work that raises, cancellation, and a gate whose close raises.
    """
    names = _check(names)
    async with AsyncExitStack() as stack:
        stack.push_async_callback(audit)  # registered first, so it runs last
        gates = {}
        for name in names:
            gates[name] = await stack.enter_async_context(opener(name))
        return await work(gates)
