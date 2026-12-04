import asyncio
import time


class Outpost:
    def __init__(
        self, process, max_queue_size=5, worker_count=2, job_timeout=1.0, clock=time.monotonic
    ):
        self.process = process  # async def process(job_id) -> None
        self.max_queue_size = max_queue_size
        self.worker_count = worker_count
        self.job_timeout = job_timeout  # seconds each job may run
        self.clock = clock  # call it for the current time in seconds

    async def start(self) -> None:
        """Create the bounded queue and start exactly worker_count workers."""
        pass

    def submit(self, job_id: str) -> bool:
        """Queue job_id without waiting. Return False (and count it as rejected)
        if the queue is full or shutdown has begun; otherwise True (accepted)."""
        pass

    async def shutdown(self) -> None:
        """Stop accepting, wait until every accepted job has finished, then stop
        the workers. A failed or timed-out job must not block shutdown."""
        pass

    def stats(self) -> dict:
        """Return counts: accepted, rejected, completed (succeeded), failed
        (process raised), timed_out (ran past job_timeout), active (running
        now), and queued (waiting in the queue)."""
        pass

    def oldest_queued_age(self) -> float:
        """Seconds the oldest still-queued job has waited, by self.clock.
        0.0 when nothing is queued."""
        pass
