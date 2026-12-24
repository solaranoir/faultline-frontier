"""Grading tests for challenge-wait-for-the-signal. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
No test sleeps to let other tasks run: each waits on the board's `checked`
condition for a number of predicate checks.
"""

import asyncio

import pytest
from solution import HealthBoard


async def until_checks(board, count, timeout=1.0):
    async with asyncio.timeout(timeout):
        async with board.checked:
            await board.checked.wait_for(lambda: board.checks >= count)


def run(scenario):
    async def bounded():
        async with asyncio.timeout(5):
            return await scenario()

    return asyncio.run(bounded())


def test_ws_identity():
    async def scenario():
        board = HealthBoard()
        await board.mark_healthy("r1")
        await board.mark_healthy("r1")
        assert board.healthy == {"r1"}
        waiter = asyncio.create_task(board.wait_for_quorum(2, timeout=1.0))
        await until_checks(board, 1)
        assert not waiter.done() and board.waiting == 1, "the same replica twice is one replica"
        await board.mark_healthy("r2")
        assert await waiter == {"r1", "r2"}
        assert board.waiting == 0

    run(scenario)


def test_ws_initially_satisfied():
    async def scenario():
        board = HealthBoard()
        for name in ("r1", "r2", "r3"):
            await board.mark_healthy(name)
        assert await board.wait_for_quorum(2, timeout=0) == {"r1", "r2", "r3"}
        assert await board.wait_until_healthy("r2", timeout=0) == {"r1", "r2", "r3"}
        assert board.checks == 2, "one check each, no waiting"
        assert board.waiting == 0

    run(scenario)


def test_ws_unsatisfying_notification():
    async def scenario():
        board = HealthBoard()
        waiters = [asyncio.create_task(board.wait_for_quorum(2, timeout=1.0)) for _ in range(3)]
        await until_checks(board, 3)  # each checked once and is waiting
        await board.mark_healthy("r1")  # wakes all three; 1 < 2
        await until_checks(board, 6)  # each re-checked and waits again
        assert board.checks == 6
        assert not any(w.done() for w in waiters), "a wakeup is not a satisfied predicate"
        await board.mark_healthy("r2")
        assert await asyncio.gather(*waiters) == [{"r1", "r2"}] * 3

    run(scenario)


def test_ws_multiple_waiters():
    async def scenario():
        board = HealthBoard()
        waiters = {n: asyncio.create_task(board.wait_for_quorum(n, timeout=1.0)) for n in (1, 2, 3)}
        r3 = asyncio.create_task(board.wait_until_healthy("r3", timeout=1.0))
        await until_checks(board, 4)
        await board.mark_healthy("r1")
        assert await waiters[1] == {"r1"}
        await until_checks(board, 8)  # all four re-checked after r1
        await board.mark_healthy("r2")
        assert await waiters[2] == {"r1", "r2"}
        await until_checks(board, 11)  # the other three re-checked after r2
        assert not waiters[3].done() and not r3.done(), (
            "it waits for r3, not for any second replica"
        )
        await board.mark_healthy("r3")
        assert await r3 == {"r1", "r2", "r3"}
        assert await waiters[3] == {"r1", "r2", "r3"}

    run(scenario)


def test_ws_unhealthy():
    async def scenario():
        board = HealthBoard()
        await board.mark_healthy("r1")
        await board.mark_unhealthy("r9")  # unknown: nothing to do
        await board.mark_unhealthy("r1")
        assert board.healthy == frozenset()
        waiter = asyncio.create_task(board.wait_until_healthy("r1", timeout=1.0))
        await until_checks(board, 1)
        await board.mark_healthy("r2")
        await until_checks(board, 2)
        assert not waiter.done()
        await board.mark_healthy("r1")
        assert await waiter == {"r1", "r2"}

    run(scenario)


def test_ws_timeout():
    async def scenario():
        board = HealthBoard()
        await board.mark_healthy("r1")
        with pytest.raises(TimeoutError):
            await board.wait_for_quorum(2, timeout=0.05)
        with pytest.raises(TimeoutError):
            await board.wait_until_healthy("r2", timeout=0.05)
        assert board.waiting == 0
        assert not board.changed.locked()
        await board.mark_healthy("r2")
        assert await board.wait_for_quorum(2, timeout=0) == {"r1", "r2"}

    run(scenario)


def test_ws_cancellation():
    async def scenario():
        board = HealthBoard()
        doomed = asyncio.create_task(board.wait_for_quorum(1, timeout=1.0))
        other = asyncio.create_task(board.wait_for_quorum(1, timeout=1.0))
        await until_checks(board, 2)
        doomed.cancel()
        with pytest.raises(asyncio.CancelledError):
            await doomed
        assert board.waiting == 1
        assert not board.changed.locked()
        await board.mark_healthy("r1")
        assert await other == {"r1"}
        assert board.waiting == 0

    run(scenario)


def test_ws_snapshot():
    async def scenario():
        board = HealthBoard()
        await board.mark_healthy("r1")
        await board.mark_healthy("r2")
        quorum = await board.wait_for_quorum(2, timeout=0)
        view = board.healthy
        await board.mark_unhealthy("r2")
        assert quorum == {"r1", "r2"} and type(quorum) is frozenset, "a snapshot, not a reservation"
        assert view == {"r1", "r2"} and type(view) is frozenset
        assert board.healthy == {"r1"}

    run(scenario)


def test_ws_validation():
    async def scenario():
        board = HealthBoard()
        for needed in (0, -1, True, 2.0):
            with pytest.raises(ValueError):
                await board.wait_for_quorum(needed, timeout=1.0)
        with pytest.raises(ValueError):
            await board.wait_for_quorum(1, timeout=-1)
        for name in ("", None, 3):
            for call in (
                board.mark_healthy(name),
                board.mark_unhealthy(name),
                board.wait_until_healthy(name, 1.0),
            ):
                with pytest.raises(ValueError):
                    await call
        assert board.waiting == 0 and board.checks == 0 and board.healthy == frozenset()

    run(scenario)
