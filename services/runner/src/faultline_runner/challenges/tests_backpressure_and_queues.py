"""Grading tests for challenge-backpressure-and-queues. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Workers are held with Events the test controls; every wait is bounded, so a
broken solution fails instead of hanging.
"""

import asyncio

import pytest
from solution import drain, offer

SETTLE = 50


async def settle():
    for _ in range(SETTLE):
        await asyncio.sleep(0)


def leftover_tasks():
    current = asyncio.current_task()
    return [t for t in asyncio.all_tasks() if t is not current and not t.done()]


def test_queue_offer_rejects_when_full():
    async def scenario():
        queue = asyncio.Queue(maxsize=2)
        results = [offer(queue, n) for n in range(4)]
        return results, queue.qsize(), [queue.get_nowait() for _ in range(queue.qsize())]

    results, size, items = asyncio.run(scenario())
    assert results == [True, True, False, False]
    assert size == 2 and items == [0, 1], "a rejected item must not reach the queue"


def test_queue_drain_processes_everything():
    async def scenario():
        queue = asyncio.Queue()
        for n in range(6):
            queue.put_nowait(n)

        async def process(item):
            await asyncio.sleep(0)

        done, failed = await asyncio.wait_for(drain(queue, process, workers=2), 2.0)
        return queue, done, failed, leftover_tasks()

    queue, done, failed, leftovers = asyncio.run(scenario())
    assert sorted(done) == list(range(6)) and failed == []
    assert queue.empty()
    assert leftovers == [], "every worker must be stopped and awaited"


def test_queue_drain_records_failures():
    async def scenario():
        queue = asyncio.Queue()
        for n in range(8):
            queue.put_nowait(n)

        async def process(item):
            await asyncio.sleep(0)
            if item % 3 == 0:
                raise ValueError(f"corrupt observation {item}")

        return await asyncio.wait_for(drain(queue, process, workers=2), 2.0)

    done, failed = asyncio.run(scenario())
    assert sorted(failed) == [0, 3, 6]
    assert sorted(done) == [1, 2, 4, 5, 7]
    assert not set(done) & set(failed), "each item is counted once"


def test_queue_drain_uses_the_worker_count():
    async def scenario():
        queue = asyncio.Queue()
        for n in range(5):
            queue.put_nowait(n)
        active = peak = 0
        entered = asyncio.Event()
        gate = asyncio.Event()

        async def process(item):
            nonlocal active, peak
            active += 1
            peak = max(peak, active)
            entered.set()
            await gate.wait()
            active -= 1

        task = asyncio.create_task(drain(queue, process, workers=3))
        await asyncio.wait_for(entered.wait(), 1.0)
        await settle()
        assert active == 3, f"exactly three workers should be busy, saw {active}"
        gate.set()
        done, _failed = await asyncio.wait_for(task, 2.0)
        return peak, done

    peak, done = asyncio.run(scenario())
    assert peak == 3 and sorted(done) == list(range(5))
    with pytest.raises(ValueError):
        asyncio.run(drain(asyncio.Queue(), lambda item: asyncio.sleep(0), workers=0))


def test_queue_drain_task_done_accounting():
    async def scenario():
        queue = asyncio.Queue()
        for n in range(4):
            queue.put_nowait(n)

        async def process(item):
            if item == 2:
                raise RuntimeError("worker hit a bad item")

        await asyncio.wait_for(drain(queue, process, workers=1), 2.0)
        # join() must return at once: every get() was matched by task_done().
        await asyncio.wait_for(queue.join(), 0.5)
        return leftover_tasks()

    assert asyncio.run(scenario()) == []


def test_queue_drain_cancellation_cleans_up():
    async def scenario():
        queue = asyncio.Queue()
        for n in range(4):
            queue.put_nowait(n)
        entered = asyncio.Event()
        cancelled = 0
        stop = False

        async def process(item):
            nonlocal cancelled
            if stop:
                return
            entered.set()
            try:
                await asyncio.Event().wait()
            except asyncio.CancelledError:
                cancelled += 1
                raise

        task = asyncio.create_task(drain(queue, process, workers=2))
        await asyncio.wait_for(entered.wait(), 1.0)
        await settle()
        task.cancel()
        # asyncio.wait, not wait_for: a worker that swallows cancellation must
        # fail this test, not hang it.
        await asyncio.wait({task}, timeout=2.0)
        if not task.done():
            stop = True  # stuck workers return at once from now on
            for _ in range(SETTLE):  # keep cancelling until they stop at get()
                for leftover in leftover_tasks():
                    leftover.cancel()
                await asyncio.sleep(0)
            pytest.fail("drain() did not finish after being cancelled")
        assert task.cancelled(), "the cancellation must propagate out of drain()"
        return cancelled, leftover_tasks()

    cancelled, leftovers = asyncio.run(scenario())
    assert cancelled == 2, "both busy workers must be cancelled"
    assert leftovers == [], "no worker may outlive drain()"
