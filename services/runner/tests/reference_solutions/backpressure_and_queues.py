import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


def offer(queue: asyncio.Queue, item: Any) -> bool:
    try:
        queue.put_nowait(item)
    except asyncio.QueueFull:
        return False
    return True


async def drain(
    queue: asyncio.Queue,
    process: Callable[[Any], Awaitable[Any]],
    *,
    workers: int,
) -> tuple[list[Any], list[Any]]:
    if workers < 1:
        raise ValueError("workers must be at least 1")
    done: list[Any] = []
    failed: list[Any] = []

    async def worker() -> None:
        while True:
            item = await queue.get()
            try:
                await process(item)
            except Exception:
                failed.append(item)
            else:
                done.append(item)
            finally:
                queue.task_done()

    tasks = [asyncio.create_task(worker()) for _ in range(workers)]
    try:
        await queue.join()
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    return done, failed
