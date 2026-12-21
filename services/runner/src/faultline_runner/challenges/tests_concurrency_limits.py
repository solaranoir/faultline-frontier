"""Grading tests for challenge-concurrency-limits. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
No test sleeps for real: operations wait on Events the test controls, and the
test waits for explicit signals instead of guessing how the scheduler behaves.
"""

import asyncio

import pytest
from solution import ConcurrencyLimit

SETTLE = 50  # event-loop turns given to any task that could wrongly start


async def settle():
    for _ in range(SETTLE):
        await asyncio.sleep(0)


class Held:
    """An operation that signals when it starts and finishes only when released."""

    def __init__(self, result=None):
        self.entered = asyncio.Event()
        self.release = asyncio.Event()
        self.result = result
        self.calls = 0

    async def __call__(self):
        self.calls += 1
        self.entered.set()
        await self.release.wait()
        return self.result


async def entered(op, timeout=1.0):
    await asyncio.wait_for(op.entered.wait(), timeout)


def test_concurrency_limit_validated():
    for bad in (0, -3):
        with pytest.raises(ValueError):
            ConcurrencyLimit(bad)


def test_concurrency_limit_returns_result():
    async def scenario():
        limit = ConcurrencyLimit(2)

        async def fetch():
            return {"status": "ready"}

        result = await limit.run(fetch)
        return limit, result

    limit, result = asyncio.run(scenario())
    assert result == {"status": "ready"}
    assert (limit.active, limit.waiting, limit.peak) == (0, 0, 1)


def test_concurrency_limit_never_exceeded():
    async def scenario():
        limit = ConcurrencyLimit(2)
        ops = [Held(result=i) for i in range(5)]
        tasks = [asyncio.create_task(limit.run(op)) for op in ops]
        await entered(ops[0])
        await entered(ops[1])
        await settle()
        assert [op.calls for op in ops] == [1, 1, 0, 0, 0], "only two may start"
        assert (limit.active, limit.waiting) == (2, 3)
        # Freeing one permit lets exactly one more in.
        ops[0].release.set()
        await entered(ops[2])
        await settle()
        assert [op.calls for op in ops] == [1, 1, 1, 0, 0]
        assert (limit.active, limit.waiting) == (2, 2)
        for op in ops:
            op.release.set()
        results = await asyncio.gather(*tasks)
        return limit, results

    limit, results = asyncio.run(scenario())
    assert results == [0, 1, 2, 3, 4]
    assert (limit.active, limit.waiting, limit.peak) == (0, 0, 2)


def test_concurrency_limit_released_after_failure():
    async def scenario():
        limit = ConcurrencyLimit(1)

        async def broken():
            raise ValueError("bad row")

        with pytest.raises(ValueError):
            await limit.run(broken)
        assert (limit.active, limit.waiting) == (0, 0)
        held = Held(result="next")
        task = asyncio.create_task(limit.run(held))
        await entered(held)  # a leaked permit would block this forever
        held.release.set()
        return await task

    assert asyncio.run(scenario()) == "next"


def test_concurrency_limit_released_after_cancellation():
    async def scenario():
        limit = ConcurrencyLimit(1)
        first = Held()
        task = asyncio.create_task(limit.run(first))
        await entered(first)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert (limit.active, limit.waiting) == (0, 0)
        second = Held(result="after")
        follow = asyncio.create_task(limit.run(second))
        await entered(second)
        second.release.set()
        return await follow

    assert asyncio.run(scenario()) == "after"


def test_concurrency_limit_cancelled_while_waiting():
    async def scenario():
        limit = ConcurrencyLimit(1)
        holder, queued, later = Held("a"), Held("b"), Held("c")
        holding = asyncio.create_task(limit.run(holder))
        await entered(holder)
        waiting = asyncio.create_task(limit.run(queued))
        await settle()
        assert limit.waiting == 1
        waiting.cancel()
        with pytest.raises(asyncio.CancelledError):
            await waiting
        assert limit.waiting == 0, "a cancelled waiter must leave the queue"
        last = asyncio.create_task(limit.run(later))
        await settle()
        assert later.calls == 0, "the permit is still held"
        holder.release.set()
        await entered(later)
        later.release.set()
        results = [await holding, await last]
        return limit, queued, results

    limit, queued, results = asyncio.run(scenario())
    assert queued.calls == 0, "a cancelled waiter must never run"
    assert results == ["a", "c"]
    assert (limit.active, limit.waiting, limit.peak) == (0, 0, 1)
