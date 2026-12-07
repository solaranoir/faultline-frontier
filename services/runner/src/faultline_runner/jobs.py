"""A bounded job queue with a fixed pool of workers."""

import asyncio
import logging
from collections.abc import Callable
from datetime import datetime

from .challenges import get_challenge
from .expeditions import get_expedition
from .grading import grade
from .rate_limit import RateLimiter
from .sandbox import ProjectRequest, Sandbox, SandboxRequest, SandboxResult
from .store import ExpeditionRunRecord, SubmissionRecord, SubmissionStore

Job = SubmissionRecord | ExpeditionRunRecord

log = logging.getLogger(__name__)


class SubmissionQueue:
    def __init__(
        self,
        *,
        sandbox: Sandbox,
        store: SubmissionStore,
        limiter: RateLimiter,
        expedition_limiter: RateLimiter | None = None,
        depth: int,
        workers: int,
        now: Callable[[], datetime],
    ) -> None:
        self._sandbox = sandbox
        self._store = store
        self._limiter = limiter
        self._expedition_limiter = expedition_limiter or limiter
        self._queue: asyncio.Queue[Job] = asyncio.Queue(maxsize=depth)
        self._worker_count = workers
        self._workers: list[asyncio.Task[None]] = []
        self._now = now

    def start(self) -> None:
        self._workers = [
            asyncio.create_task(self._work(), name=f"runner-worker-{i}")
            for i in range(self._worker_count)
        ]

    async def stop(self) -> None:
        for worker in self._workers:
            worker.cancel()
        await asyncio.gather(*self._workers, return_exceptions=True)

    def enqueue(self, record: Job) -> None:
        """Raises asyncio.QueueFull when the queue is at capacity."""
        self._queue.put_nowait(record)

    async def join(self) -> None:
        await self._queue.join()

    async def _work(self) -> None:
        while True:
            record = await self._queue.get()
            try:
                if isinstance(record, ExpeditionRunRecord):
                    await self._process_run(record)
                else:
                    await self._process(record)
            finally:
                limiter = (
                    self._expedition_limiter
                    if isinstance(record, ExpeditionRunRecord)
                    else self._limiter
                )
                limiter.release(record.client_key)
                self._queue.task_done()

    async def _process_run(self, record: ExpeditionRunRecord) -> None:
        expedition = get_expedition(record.expedition_id)
        if expedition is None:  # validated before enqueue; defensive
            raise RuntimeError(f"unknown expedition {record.expedition_id}")
        record.status = "running"
        request = ProjectRequest(expedition, record.stage_id, record.files)
        try:
            result = await self._sandbox.run(request)
        except Exception:
            log.exception("sandbox failed for expedition run %s", record.run_id)
            result = SandboxResult("failed_to_start", None, None, b"", b"")

        record.graded = grade(request.as_challenge(), result)
        record.completed_at = self._now()
        record.status = "completed"
        record.files = {}  # the runner keeps no learner files after a run

    async def _process(self, record: SubmissionRecord) -> None:
        challenge = get_challenge(record.challenge_id)
        if challenge is None:  # validated before enqueue; defensive
            raise RuntimeError(f"unknown challenge {record.challenge_id}")
        record.status = "running"

        try:
            result = await self._sandbox.run(SandboxRequest(challenge, record.source))
        except Exception:
            log.exception("sandbox failed for submission %s", record.submission_id)
            result = SandboxResult("failed_to_start", None, None, b"", b"")

        record.graded = grade(challenge, result)
        record.completed_at = self._now()
        record.status = "completed"
        record.source = ""  # not needed after grading; retention policy is TBD
