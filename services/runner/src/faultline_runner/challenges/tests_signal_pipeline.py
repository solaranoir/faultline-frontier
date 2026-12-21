"""Grading tests for challenge-signal-pipeline. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
The source is an async generator that counts how far it has been read and
whether it was closed. Workers are held with Events the test controls; every
wait is bounded, so a broken solution fails instead of hanging.
"""

import asyncio

import pytest
from solution import Report, run_pipeline

SETTLE = 50


async def settle():
    for _ in range(SETTLE):
        await asyncio.sleep(0)


def leftover_tasks():
    current = asyncio.current_task()
    return [t for t in asyncio.all_tasks() if t is not current and not t.done()]


class Source:
    def __init__(self, count=20, *, fail_after=None):
        self.count = count
        self.fail_after = fail_after
        self.pulled = 0
        self.closed = False

    async def stream(self):
        try:
            for n in range(self.count):
                await asyncio.sleep(0)
                if n == self.fail_after:
                    raise ConnectionError("radio link lost")
                self.pulled += 1
                yield {"id": n, "signal_db": -60 - n}
        finally:
            self.closed = True


async def flaky(observation):
    await asyncio.sleep(0)
    if observation["id"] % 3 == 0:
        raise ValueError(f"corrupt observation {observation['id']}")


async def finish(task):
    await asyncio.wait({task}, timeout=2.0)
    if not task.done():
        pytest.fail("run_pipeline() never finished")


def test_pipeline_accounts_for_every_observation():
    async def scenario():
        source, report = Source(20), Report()
        await asyncio.wait_for(run_pipeline(source.stream(), flaky, report), 2.0)
        return source, report, leftover_tasks()

    source, report, leftovers = asyncio.run(scenario())
    assert sorted(report.succeeded + report.failed) == list(range(20)), (
        "every observation exactly once"
    )
    assert sorted(report.failed) == [n for n in range(20) if n % 3 == 0]
    assert source.closed
    assert leftovers == [], "every worker must be stopped and awaited"


def run_blocked(workers, capacity):
    async def scenario():
        source, report = Source(20), Report()
        active = peak = 0
        gate = asyncio.Event()

        async def held(observation):
            nonlocal active, peak
            active += 1
            peak = max(peak, active)
            await gate.wait()
            active -= 1

        task = asyncio.create_task(
            run_pipeline(source.stream(), held, report, workers=workers, capacity=capacity)
        )
        await settle()
        pulled_while_blocked = source.pulled
        gate.set()
        await finish(task)
        task.result()
        return pulled_while_blocked, peak, report

    return asyncio.run(scenario())


def test_pipeline_queue_is_bounded():
    pulled, peak, report = run_blocked(workers=2, capacity=5)
    # two observations in the workers, five in the queue, one waiting in put()
    assert pulled == 2 + 5 + 1, (
        f"read {pulled} observations ahead; the producer must wait at a full queue"
    )
    assert peak == 2, "two workers, so at most two observations in progress"
    assert sorted(report.succeeded) == list(range(20))


def test_pipeline_honors_workers_and_capacity():
    pulled, peak, report = run_blocked(workers=3, capacity=2)
    assert pulled == 3 + 2 + 1
    assert peak == 3
    assert sorted(report.succeeded) == list(range(20))


def test_pipeline_completion_order_is_recorded():
    async def scenario():
        report = Report()
        releases = {n: asyncio.Event() for n in range(4)}

        async def process(observation):
            await releases[observation["id"]].wait()

        task = asyncio.create_task(run_pipeline(Source(4).stream(), process, report, workers=4))
        await settle()
        for n in (2, 0, 3, 1):
            releases[n].set()
            await settle()
        await finish(task)
        task.result()
        return report

    report = asyncio.run(scenario())
    assert report.succeeded == [2, 0, 3, 1], (
        "record each outcome when it completes, not in arrival order"
    )


def test_pipeline_source_failure_drains_accepted():
    async def scenario():
        source, report = Source(20, fail_after=7), Report()
        task = asyncio.create_task(run_pipeline(source.stream(), flaky, report))
        await finish(task)
        return source, report, task, leftover_tasks()

    source, report, task, leftovers = asyncio.run(scenario())
    with pytest.raises(ConnectionError):
        task.result()
    assert sorted(report.succeeded + report.failed) == list(range(7)), (
        "finish what was accepted before re-raising"
    )
    assert source.closed
    assert leftovers == []


def test_pipeline_cancellation_cleans_up():
    async def scenario():
        source, report = Source(20), Report()
        cancelled = 0
        stop = False

        async def stuck(observation):
            nonlocal cancelled
            if stop:
                return
            try:
                await asyncio.Event().wait()
            except asyncio.CancelledError:
                cancelled += 1
                raise

        task = asyncio.create_task(run_pipeline(source.stream(), stuck, report))
        await settle()
        task.cancel()
        await asyncio.wait({task}, timeout=2.0)
        if not task.done():
            stop = True  # stuck workers return at once from now on
            for _ in range(SETTLE):  # keep cancelling until they stop at get()
                for leftover in leftover_tasks():
                    leftover.cancel()
                await asyncio.sleep(0)
            pytest.fail("run_pipeline() did not finish after being cancelled")
        # checked here: asyncio.run() would close an abandoned source itself
        return source.closed, task, cancelled, leftover_tasks()

    closed, task, cancelled, leftovers = asyncio.run(scenario())
    assert task.cancelled(), "the cancellation must propagate"
    assert cancelled == 2, "both busy workers are cancelled"
    assert closed, "close the source when cancelled"
    assert leftovers == []
