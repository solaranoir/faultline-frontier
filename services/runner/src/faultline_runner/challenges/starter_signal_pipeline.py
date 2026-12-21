import asyncio  # noqa: F401
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import aclosing  # noqa: F401
from dataclasses import dataclass, field


@dataclass
class Report:
    """Where run_pipeline() records each observation's outcome, by id."""

    succeeded: list[int] = field(default_factory=list)
    failed: list[int] = field(default_factory=list)


async def run_pipeline(
    source: AsyncIterator[dict],
    process: Callable[[dict], Awaitable[None]],
    report: Report,
    *,
    workers: int = 2,
    capacity: int = 5,
) -> None:
    """Feed observations from source through a bounded queue to workers.

    - Admission: put each observation on an asyncio.Queue(maxsize=capacity),
      waiting while it is full, so the source is not read ahead.
    - Processing: `workers` concurrent workers await process(observation).
      Success appends observation["id"] to report.succeeded; an Exception
      appends it to report.failed, and the worker carries on.
    - Normal end: when the source is exhausted, wait until every accepted
      observation is processed, then stop the workers and wait for them.
    - Source failure: if the source raises, finish every observation already
      accepted, stop the workers, then re-raise the source's error.
    - Cancellation: stop reading, cancel the workers, wait for them, and let
      the cancellation propagate.
    - Always close the source and leave no task running.
    """
    pass
