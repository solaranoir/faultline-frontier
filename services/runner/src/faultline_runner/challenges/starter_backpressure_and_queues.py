import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


def offer(queue: asyncio.Queue, item: Any) -> bool:
    """Admit item without waiting, or reject it.

    Return True if the item was put on the queue, False if the queue is full.
    Never wait and never raise for a full queue.
    """
    pass


async def drain(
    queue: asyncio.Queue,
    process: Callable[[Any], Awaitable[Any]],
    *,
    workers: int,
) -> tuple[list[Any], list[Any]]:
    """Process everything on the queue with `workers` concurrent workers.

    - Each worker repeatedly takes an item and awaits process(item).
    - An item whose process() returns goes in `done`; one whose process()
      raises an Exception goes in `failed`, and the worker carries on.
    - Call task_done() exactly once for every item taken, success or not.
    - Wait for the queue to be fully processed (join()), then stop the
      workers and wait for them to finish: no task may be left running.
    - If drain() itself is cancelled, cancel the workers too, wait for them,
      and let the cancellation propagate.
    - Return (done, failed). Raise ValueError if workers < 1.
    """
    pass
