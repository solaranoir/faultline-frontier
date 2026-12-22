"""Grading tests for challenge-cancellation-and-rollback. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.

FakePool is the documented fake database:
- Writes made through a connection are pending until commit() applies them
  all at once; rollback() discards them.
- commit() applies the writes first and then awaits the server's
  acknowledgement. With pool.hold_commit_ack set, the acknowledgement waits
  for pool.ack_released: a caller cancelled there has already committed.
- rollback() after commit() started raises RuntimeError, like a driver whose
  transaction is already closed.
Every wait is bounded, so a broken solution fails instead of hanging.
"""

import asyncio

import pytest
from solution import deposit, transaction


class FakeConnection:
    def __init__(self, pool):
        self.pool = pool
        self.pending = []
        self.state = "idle"

    async def begin(self):
        await asyncio.sleep(0)
        self.state = "open"

    async def credit(self, account, amount):
        assert self.state == "open", "credit() outside a transaction"
        await asyncio.sleep(0)
        self.pending.append(("credit", account, amount))

    async def record(self, request_id):
        assert self.state == "open", "record() outside a transaction"
        self.pending.append(("record", request_id))

    async def seen(self, request_id):
        await asyncio.sleep(0)
        return request_id in self.pool.request_ids or ("record", request_id) in self.pending

    async def commit(self):
        assert self.state == "open", "commit() outside a transaction"
        self.state = "committed"
        for write in self.pending:  # the server applies the writes...
            if write[0] == "credit":
                self.pool.balances[write[1]] = self.pool.balances.get(write[1], 0) + write[2]
            else:
                self.pool.request_ids.add(write[1])
        self.pending = []
        self.pool.commits += 1
        self.pool.commit_applied.set()
        if self.pool.hold_commit_ack:  # ...then the acknowledgement may be slow
            await self.pool.ack_released.wait()

    async def rollback(self):
        if self.state == "committed":
            raise RuntimeError("rollback() after commit(): the transaction is closed")
        await asyncio.sleep(0)
        self.pending = []
        self.state = "rolled back"
        self.pool.rollbacks += 1


class FakePool:
    def __init__(self):
        self.balances = {}
        self.request_ids = set()
        self.open = 0
        self.commits = 0
        self.rollbacks = 0
        self.hold_commit_ack = False
        self.commit_applied = asyncio.Event()
        self.ack_released = asyncio.Event()

    async def acquire(self):
        await asyncio.sleep(0)
        self.open += 1
        return FakeConnection(self)

    def release(self, conn):
        self.open -= 1


async def finish(task):
    """Wait for task without hanging if the solution swallows cancellation."""
    await asyncio.wait({task}, timeout=2.0)
    if not task.done():
        pytest.fail("the transaction never finished")
    return task


def test_tx_commits_on_success():
    async def scenario():
        pool = FakePool()
        async with transaction(pool) as conn:
            await conn.credit("A", 100)
        return pool

    pool = asyncio.run(scenario())
    assert pool.balances == {"A": 100} and pool.commits == 1 and pool.rollbacks == 0
    assert pool.open == 0, "the connection must be released"


def test_tx_rolls_back_on_error():
    async def scenario():
        pool = FakePool()
        with pytest.raises(ValueError, match="bad amount"):
            async with transaction(pool) as conn:
                await conn.credit("A", 100)
                raise ValueError("bad amount")
        return pool

    pool = asyncio.run(scenario())
    assert pool.balances == {} and pool.commits == 0 and pool.rollbacks == 1
    assert pool.open == 0, "the connection must be released"


def test_tx_cancel_before_commit_rolls_back():
    async def scenario():
        pool = FakePool()
        started = asyncio.Event()

        async def transfer():
            async with transaction(pool) as conn:
                await conn.credit("A", 100)
                started.set()
                await asyncio.Event().wait()  # stuck before commit

        task = asyncio.create_task(transfer())
        await asyncio.wait_for(started.wait(), 1.0)
        task.cancel()
        await finish(task)
        return pool, task

    pool, task = asyncio.run(scenario())
    assert task.cancelled(), "CancelledError must propagate, not be swallowed"
    assert pool.balances == {} and pool.commits == 0
    assert pool.rollbacks == 1, "CancelledError is not an Exception: roll back on it too"
    assert pool.open == 0, "the connection must be released"


def test_tx_cancel_after_commit_keeps_the_write():
    async def scenario():
        pool = FakePool()
        pool.hold_commit_ack = True

        async def transfer():
            async with transaction(pool) as conn:
                await conn.credit("A", 100)

        task = asyncio.create_task(transfer())
        await asyncio.wait_for(pool.commit_applied.wait(), 1.0)
        task.cancel()  # the caller gives up while the acknowledgement is slow
        await finish(task)
        return pool, task

    pool, task = asyncio.run(scenario())
    assert task.cancelled(), "the caller's cancellation must propagate"
    assert pool.balances == {"A": 100}, "the server already committed: cancelling cannot undo it"
    assert pool.rollbacks == 0
    assert pool.open == 0, "the connection must be released"


def test_deposit_is_idempotent():
    async def scenario():
        pool = FakePool()
        first = await asyncio.wait_for(deposit(pool, "req-1", "A", 100), 1.0)
        second = await asyncio.wait_for(deposit(pool, "req-1", "A", 100), 1.0)
        other = await asyncio.wait_for(deposit(pool, "req-2", "A", 5), 1.0)
        return pool, first, second, other

    pool, first, second, other = asyncio.run(scenario())
    assert (first, second, other) == (True, False, True)
    assert pool.balances == {"A": 105}
    assert pool.open == 0


def test_deposit_retry_after_ambiguous_commit():
    async def scenario():
        pool = FakePool()
        pool.hold_commit_ack = True
        task = asyncio.create_task(deposit(pool, "req-7", "A", 100))
        await asyncio.wait_for(pool.commit_applied.wait(), 1.0)
        task.cancel()  # outcome unknown to the caller
        await finish(task)
        pool.hold_commit_ack = False
        retried = await asyncio.wait_for(deposit(pool, "req-7", "A", 100), 1.0)
        return pool, retried

    pool, retried = asyncio.run(scenario())
    assert retried is False, "the retry must see that req-7 already committed"
    assert pool.balances == {"A": 100}, "credited exactly once"
    assert pool.open == 0
