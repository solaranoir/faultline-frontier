import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import aclosing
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
    queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=capacity)

    async def worker() -> None:
        while True:
            observation = await queue.get()
            try:
                await process(observation)
            except Exception:
                report.failed.append(observation["id"])
            else:
                report.succeeded.append(observation["id"])
            finally:
                queue.task_done()

    tasks = [asyncio.create_task(worker()) for _ in range(workers)]
    try:
        try:
            async with aclosing(source) as observations:
                async for observation in observations:
                    await queue.put(observation)
        except Exception:
            await queue.join()  # finish what was accepted, then report the failure
            raise
        await queue.join()
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
