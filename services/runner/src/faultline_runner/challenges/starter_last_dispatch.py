import asyncio
from collections.abc import Awaitable, Callable
from contextvars import ContextVar
from dataclasses import dataclass, field
from typing import Any

request_id: ContextVar[str] = ContextVar("request_id", default="-")


@dataclass
class Report:
    results: dict[str, Any] = field(default_factory=dict)
    timed_out: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)


async def fetch_all(
    services: dict[str, Callable[[], Awaitable[Any]]],
    *,
    request: str,
    deadline: float,
    limit: int = 2,
    timeouts: dict[str, float] | None = None,
    default_timeout: float = 1.0,
) -> Report:
    """Call every service concurrently and report what came back.

    - deadline: seconds for the whole fetch, shared by every call, counted
      from when fetch_all starts. Waiting for a permit uses it up too.
    - limit: one shared limit; at most `limit` services run at once.
    - Each call runs for at most min(its timeout, the time left). Its
      timeout is timeouts[name], or default_timeout if it has none. A
      service whose turn comes after the deadline is not called at all.
    - Outcomes: a result goes in results[name]; TimeoutError puts name in
      timed_out; ConnectionError puts it in failed. Lists follow the order
      of `services`.
    - Any other exception is a bug: cancel the other calls and let it
      propagate (an asyncio.TaskGroup raises it in an ExceptionGroup).
      The caller's cancellation propagates too.
    - Every service runs with request_id set to `request`; after fetch_all
      returns or raises, the caller's own request_id is unchanged.
    - Raise ValueError if limit < 1 or deadline is not greater than 0.
    """
    pass
