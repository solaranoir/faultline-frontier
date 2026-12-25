"""Close Every Gate: dynamic async resources with AsyncExitStack (issue 324).

opener(name) returns an async context manager for one gate; entering it opens
the gate. Which gates, and how many, is only known at runtime.
"""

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
    # TODO: validate with _check, then enter each gate on an AsyncExitStack and transfer
    # ownership to the caller with pop_all() only once every gate is open.
    raise NotImplementedError


async def patrol(names: Sequence[str], opener: Opener,
                 work: Callable[[dict[str, Any]], Awaitable[Any]],
                 audit: Callable[[], Awaitable[None]]) -> Any:
    """Open the gates, run work(gates), close everything, then await audit() last.

    Every exit path closes every gate that opened, newest first: success, a gate that
    fails to open, work that raises, cancellation, and a gate whose close raises.
    """
    # TODO: validate with _check; register audit so it runs after every gate has closed;
    # open the gates on the same stack; return the result of work(gates).
    raise NotImplementedError
