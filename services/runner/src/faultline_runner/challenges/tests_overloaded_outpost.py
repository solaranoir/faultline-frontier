"""Grading tests for challenge-overloaded-outpost. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio

from solution import Outpost


class FakeClock:
    def __init__(self, now: float = 0.0):
        self.now = now

    def __call__(self) -> float:
        return self.now


class Jobs:
    """A process() that records concurrency and can hold each job open."""

    def __init__(self):
        self.active = 0
        self.peak = 0
        self.started: list[str] = []
        self.gates: dict[str, asyncio.Event] = {}
        self.hold_all = asyncio.Event()
        self.hold_all.set()

    def release(self, job_id: str) -> None:
        self.gates.setdefault(job_id, asyncio.Event()).set()

    async def process(self, job_id: str) -> None:
        self.started.append(job_id)
        self.active += 1
        self.peak = max(self.peak, self.active)
        try:
            await asyncio.sleep(0)  # real work yields; let other jobs overlap
            await self.hold_all.wait()
            if job_id in self.gates:
                await self.gates[job_id].wait()
            if job_id.startswith("bad"):
                raise ValueError(f"cannot process {job_id}")
            if job_id.startswith("slow"):
                await asyncio.sleep(3600)
        finally:
            self.active -= 1


async def settle(rounds: int = 10) -> None:
    for _ in range(rounds):
        await asyncio.sleep(0)


def run(scenario):
    async def guarded():
        return await asyncio.wait_for(scenario(), timeout=3)

    return asyncio.run(guarded())


def finished(stats: dict) -> int:
    return stats["completed"] + stats["failed"] + stats["timed_out"]


def test_overloaded_outpost_accepts_and_processes():
    async def scenario():
        jobs = Jobs()
        outpost = Outpost(jobs.process)
        await outpost.start()
        assert all(outpost.submit(f"job{i}") for i in range(5))
        await outpost.shutdown()
        stats = outpost.stats()
        assert stats["accepted"] == 5 and stats["completed"] == 5, stats
        assert stats["rejected"] == 0 and stats["active"] == 0 and stats["queued"] == 0, stats

    run(scenario)


def test_overloaded_outpost_rejects_when_full():
    async def scenario():
        jobs = Jobs()
        jobs.hold_all.clear()  # the database is stuck
        outpost = Outpost(jobs.process, max_queue_size=5, worker_count=2)
        await outpost.start()
        assert outpost.submit("a") and outpost.submit("b")
        await settle()  # both workers are now busy with a and b
        results = [outpost.submit(f"q{i}") for i in range(8)]
        assert results == [True] * 5 + [False] * 3, f"5 fit in the queue, 3 rejected: {results}"
        stats = outpost.stats()
        assert (stats["accepted"], stats["rejected"]) == (7, 3), stats
        assert (stats["active"], stats["queued"]) == (2, 5), stats
        jobs.hold_all.set()
        await outpost.shutdown()
        assert outpost.stats()["completed"] == 7

    run(scenario)


def test_overloaded_outpost_concurrency_limit():
    async def scenario():
        jobs = Jobs()
        outpost = Outpost(jobs.process, max_queue_size=5, worker_count=2)
        await outpost.start()
        accepted = 0
        for i in range(20):
            for _ in range(1000):
                if outpost.submit(f"job{i}"):
                    accepted += 1
                    break
                await asyncio.sleep(0)  # wait for room, like a producer with backpressure
        await outpost.shutdown()
        assert jobs.peak == 2, f"exactly two workers should run at once, peak was {jobs.peak}"
        assert outpost.stats()["completed"] == accepted == 20

    run(scenario)


def test_overloaded_outpost_timeouts_and_failures():
    async def scenario():
        jobs = Jobs()
        outpost = Outpost(jobs.process, max_queue_size=5, worker_count=2, job_timeout=0.05)
        await outpost.start()
        for job_id in ("ok1", "slow1", "bad1", "ok2", "ok3"):
            assert outpost.submit(job_id)
        await outpost.shutdown()
        stats = outpost.stats()
        assert stats["timed_out"] == 1, f"slow1 should time out: {stats}"
        assert stats["failed"] == 1, f"bad1 should be recorded as failed: {stats}"
        assert stats["completed"] == 3, stats
        assert jobs.started.count("ok3") == 1, "workers keep going after a failure"

    run(scenario)


def test_overloaded_outpost_graceful_shutdown():
    async def scenario():
        jobs = Jobs()
        for job_id in ("a", "b", "c"):
            jobs.gates[job_id] = asyncio.Event()
        outpost = Outpost(jobs.process, max_queue_size=5, worker_count=2)
        await outpost.start()
        for job_id in ("a", "b", "c"):
            assert outpost.submit(job_id)
        await settle()
        stopping = asyncio.create_task(outpost.shutdown())
        await settle()
        assert outpost.submit("late") is False, "no new work once shutdown has begun"
        assert not stopping.done(), "shutdown waits for accepted work"
        for job_id in ("a", "b", "c"):
            jobs.release(job_id)
        await stopping
        stats = outpost.stats()
        assert stats["completed"] == 3 and stats["rejected"] == 1, stats
        others = asyncio.all_tasks() - {asyncio.current_task()}
        assert not others, f"workers still running after shutdown: {others}"

    run(scenario)


def test_overloaded_outpost_queue_age():
    async def scenario():
        clock, jobs = FakeClock(), Jobs()
        for job_id in ("first", "q1", "q2"):
            jobs.gates[job_id] = asyncio.Event()
        outpost = Outpost(jobs.process, max_queue_size=5, worker_count=1, clock=clock)
        await outpost.start()
        assert outpost.oldest_queued_age() == 0.0
        outpost.submit("first")
        await settle()  # the only worker takes it
        clock.now = 1.0
        outpost.submit("q1")
        clock.now = 3.0
        outpost.submit("q2")
        clock.now = 10.0
        assert outpost.oldest_queued_age() == 9.0, "q1 has waited since 1 s"
        jobs.release("first")
        await settle()
        assert outpost.oldest_queued_age() == 7.0, "q1 started; q2 has waited since 3 s"
        jobs.release("q1")
        jobs.release("q2")
        await outpost.shutdown()
        assert outpost.oldest_queued_age() == 0.0
        assert finished(outpost.stats()) == outpost.stats()["accepted"] == 3

    run(scenario)
