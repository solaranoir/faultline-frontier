"""Reference solution for challenge-overloaded-outpost."""

import asyncio
import time
from collections import deque


class Outpost:
    def __init__(
        self, process, max_queue_size=5, worker_count=2, job_timeout=1.0, clock=time.monotonic
    ):
        self.process = process
        self.max_queue_size = max_queue_size
        self.worker_count = worker_count
        self.job_timeout = job_timeout
        self.clock = clock
        self._queue = None
        self._workers = []
        self._enqueued_at = deque()
        self._closed = False
        self._active = 0
        self._counts = dict(accepted=0, rejected=0, completed=0, failed=0, timed_out=0)

    async def start(self) -> None:
        self._queue = asyncio.Queue(self.max_queue_size)
        self._workers = [asyncio.create_task(self._work()) for _ in range(self.worker_count)]

    def submit(self, job_id: str) -> bool:
        if self._closed or self._queue is None:
            self._counts["rejected"] += 1
            return False
        try:
            self._queue.put_nowait(job_id)
        except asyncio.QueueFull:
            self._counts["rejected"] += 1
            return False
        self._enqueued_at.append(self.clock())
        self._counts["accepted"] += 1
        return True

    async def _work(self) -> None:
        while True:
            job_id = await self._queue.get()
            try:
                if job_id is None:
                    return
                self._enqueued_at.popleft()
                self._active += 1
                try:
                    async with asyncio.timeout(self.job_timeout):
                        await self.process(job_id)
                except TimeoutError:
                    self._counts["timed_out"] += 1
                except Exception:
                    self._counts["failed"] += 1
                else:
                    self._counts["completed"] += 1
                finally:
                    self._active -= 1
            finally:
                self._queue.task_done()

    async def shutdown(self) -> None:
        self._closed = True
        await self._queue.join()
        for _ in self._workers:
            await self._queue.put(None)
        await asyncio.gather(*self._workers)

    def stats(self) -> dict:
        queued = len(self._enqueued_at)
        return {**self._counts, "active": self._active, "queued": queued}

    def oldest_queued_age(self) -> float:
        if not self._enqueued_at:
            return 0.0
        return self.clock() - self._enqueued_at[0]
