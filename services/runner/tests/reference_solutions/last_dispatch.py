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
    if limit < 1 or not deadline > 0:
        raise ValueError("limit must be at least 1 and deadline greater than 0")
    timeouts = timeouts or {}
    loop = asyncio.get_running_loop()
    cutoff = loop.time() + deadline
    permits = asyncio.Semaphore(limit)
    outcomes: dict[str, tuple[str, Any]] = {}

    async def one(name: str, call: Callable[[], Awaitable[Any]]) -> None:
        async with permits:
            remaining = cutoff - loop.time()
            if remaining <= 0:
                outcomes[name] = ("timed_out", None)
                return
            try:
                async with asyncio.timeout(min(timeouts.get(name, default_timeout), remaining)):
                    outcomes[name] = ("ok", await call())
            except TimeoutError:
                outcomes[name] = ("timed_out", None)
            except ConnectionError:
                outcomes[name] = ("failed", None)

    token = request_id.set(request)
    try:
        async with asyncio.TaskGroup() as group:
            for name, call in services.items():
                group.create_task(one(name, call))
    finally:
        request_id.reset(token)

    report = Report()
    for name in services:
        kind, value = outcomes[name]
        if kind == "ok":
            report.results[name] = value
        elif kind == "timed_out":
            report.timed_out.append(name)
        else:
            report.failed.append(name)
    return report
