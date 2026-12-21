import { LessonSchema } from "../../schemas/lesson";

/** Issue 322: the cancellation section of Accepting Work Isn't Finishing It, corrected and expanded. */
export const cancellationAndRollbackLesson = LessonSchema.parse({
  id: "lesson-cancellation-and-rollback",
  slug: "cancellation-and-rollback",
  title: "No Taking It Back: Cancellation, Commit, and Rollback",
  summary:
    "A rancher's client gave up on a transfer after two seconds. The bank had committed it at 1.9. Learn what cancelling a task does and doesn't undo, put rollback on the right side of the commit, and make the retry safe when nobody knows whether the first attempt worked.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-cancellation-and-rollback",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain why cancelling a caller does not guarantee that the work it started is rolled back",
    "Name the states of a remote operation and which of them leave the outcome unknown",
    "Handle CancelledError as a BaseException: roll back and release resources without swallowing it",
    "Write a transaction boundary that rolls back before commit and never after it",
    "Make retries idempotent, and test cancellation before and after commit with fakes and with real connections",
  ],
  prerequisites: [
    "Duplicate Writes: The Phantom POST",
    "Out of Time: Racing the Deadline",
  ],
  content: [
    {
      type: "text",
      content:
        "At the Assay Bank a rancher's app sends a transfer of 100 dollars and gives up after two seconds: the request task is cancelled and the rancher sees \"transfer failed\". The bank's database committed the transfer at 1.9 seconds; only the reply was slow. The rancher taps Retry, and the bank moves another 100 dollars. Nothing here malfunctioned. Every component did exactly what it was built to do, and the rancher still paid twice, because the app treated cancellation as if it had undone the work.",
    },
    {
      type: "text",
      content:
        '1. Cancellation does not guarantee rollback. task.cancel() asks one task to stop: Python raises CancelledError inside it at its next await. Whatever that task had already caused elsewhere is not undone by the cancellation itself. A request already sent may still be processed; a transaction already committed stays committed; a file already written stays written. Cancellation can stop work from starting, and code can react to it by rolling back what is not yet committed. It cannot reach back and reverse effects that are already final. So the useful question is never "was the caller cancelled?" but "how far did the work get?"',
    },
    {
      type: "text",
      content:
        "2. The states of a remote operation. Not sent: cancelling now means the work never happens. Sent, not yet started: the server may still run it after the client is gone. Started, not committed: the server should roll it back, if it notices the client left (a closed connection) or the transaction times out. Committed, reply not yet received: the work is done, and the client cannot know. Reply received: the client knows the outcome. The fourth state is the dangerous one, and a timeout or cancellation after the request was sent always lands the client in uncertainty between the second and fourth: the outcome is ambiguous. The only safe responses to an ambiguous outcome are to look it up, or to retry in a way that cannot apply twice.",
    },
    {
      type: "text",
      content:
        "3. CancelledError is not an ordinary Exception. Since Python 3.8, asyncio.CancelledError derives from BaseException, like KeyboardInterrupt, so that except Exception doesn't swallow a cancellation by accident. The flip side: cleanup written as except Exception does not run when the task is cancelled. Put cleanup that must always happen in finally, or catch BaseException, do the cleanup, and re-raise. Never catch CancelledError and carry on: the code that cancelled the task, a timeout or a TaskGroup, is waiting for it to finish.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

log = []

async def transfer_with_exception_cleanup():
    try:
        await asyncio.Event().wait()          # stuck mid-transfer
    except Exception:
        log.append("rolled back (except Exception)")
        raise

async def transfer_with_finally_cleanup():
    try:
        await asyncio.Event().wait()
    finally:
        log.append("cleaned up (finally)")

async def cancel_soon(coroutine):
    task = asyncio.create_task(coroutine)
    await asyncio.sleep(0)                    # let it start
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

async def main():
    print(issubclass(asyncio.CancelledError, Exception))  # False
    await cancel_soon(transfer_with_exception_cleanup())
    await cancel_soon(transfer_with_finally_cleanup())
    print(log)

asyncio.run(main())
# False
# ['cleaned up (finally)']`,
      explanation:
        "Executable. The except Exception handler never ran: the cancellation went straight past it. The finally block ran, and the CancelledError still propagated to the code that cancelled the task.",
    },
    {
      type: "text",
      content:
        "4. Put rollback on the right side of the commit. A transaction boundary has two halves. Before commit() starts, nothing is final: any exception, including cancellation, should roll back and re-raise. Once commit() has started, the server may already have applied it, so a rollback is wrong (and most drivers will refuse, because the transaction is closed). Release the connection on every path. The fake below is the fixture this lesson's examples and its Proving Grounds use. Its documented cancellation behaviour: writes stay pending until commit() applies them all at once; commit() applies the writes before it awaits the acknowledgement, so a cancellation during commit() leaves them applied; and rollback() after commit() raises RuntimeError.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import asynccontextmanager

class FakePool:
    """A database fake. Writes are pending until commit() applies them."""
    def __init__(self):
        self.balances = {"A": 1_000}
        self.open = 0
        self.rollbacks = 0
        self.slow_ack = asyncio.Event()       # set it to let commit() return
        self.slow_ack.set()

    async def acquire(self):
        self.open += 1
        return FakeConnection(self)

    def release(self, conn):
        self.open -= 1

class FakeConnection:
    def __init__(self, pool):
        self.pool, self.pending, self.committed = pool, [], False

    async def begin(self):
        await asyncio.sleep(0)

    async def debit(self, account, amount):
        self.pending.append((account, -amount))

    async def commit(self):
        self.committed = True
        for account, change in self.pending:  # applied on the server...
            self.pool.balances[account] += change
        await self.pool.slow_ack.wait()       # ...then the reply may be slow

    async def rollback(self):
        if self.committed:
            raise RuntimeError("transaction already committed")
        self.pending.clear()
        self.pool.rollbacks += 1

@asynccontextmanager
async def transaction(pool):
    conn = await pool.acquire()
    try:
        await conn.begin()
        try:
            yield conn
        except BaseException:                 # includes CancelledError
            await conn.rollback()
            raise
        await conn.commit()                   # outside the rollback handler
    finally:
        pool.release(conn)`,
      explanation:
        "Illustrative of a pattern, but complete: the next two examples import nothing and run against exactly this code. commit() sits outside the try whose handler rolls back, so a cancellation that arrives during commit() releases the connection and propagates without attempting a rollback.",
    },
    {
      type: "text",
      content:
        "5. Cancellation before commit. To cancel at an exact point, synchronize with an Event instead of sleeping: the transfer sets started after its debit and then waits on something that never happens, the test waits for started and cancels. The debit is still pending, so the transaction rolls back, the connection is released, and the CancelledError reaches the test.",
    },
    {
      type: "code",
      language: "python",
      code: `async def test_cancel_before_commit_rolls_back():
    pool = FakePool()
    started = asyncio.Event()

    async def transfer():
        async with transaction(pool) as conn:
            await conn.debit("A", 100)
            started.set()
            await asyncio.Event().wait()      # stuck before commit

    task = asyncio.create_task(transfer())
    await started.wait()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    assert task.cancelled()
    assert pool.balances["A"] == 1_000        # the debit never applied
    assert pool.rollbacks == 1                # and the transaction was closed
    assert pool.open == 0                     # connection released

asyncio.run(test_cancel_before_commit_rolls_back())`,
      explanation:
        "Executable, appended to the fixture above. Swap except BaseException for except Exception in transaction() and this test fails on the rollback count. The balance alone would not catch it: the debit was never committed, but the transaction would be left open on a connection that goes back to the pool, still holding its locks.",
    },
    {
      type: "text",
      content:
        "6. Cancellation after commit. Now hold the acknowledgement instead: the fake applies the debit and then waits on slow_ack, which the test leaves unset. Cancel there and the caller sees exactly what the rancher's app saw, a CancelledError, while the bank's balance has already changed. The transaction boundary did its job: it did not try to roll back, it released the connection, and it let the cancellation propagate. What it cannot do is tell the caller the transfer happened. That is the ambiguous outcome from section 2, and no amount of cancellation handling resolves it.",
    },
    {
      type: "code",
      language: "python",
      code: `async def test_cancel_after_commit_keeps_the_write():
    pool = FakePool()
    pool.slow_ack.clear()                     # the reply will be slow
    committed = asyncio.Event()

    async def transfer():
        async with transaction(pool) as conn:
            await conn.debit("A", 100)
        committed.set()                       # never reached

    task = asyncio.create_task(transfer())
    while pool.balances["A"] == 1_000:        # wait until commit applied
        await asyncio.sleep(0)
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    assert task.cancelled()                   # the caller saw a failure...
    assert pool.balances["A"] == 900          # ...but the debit happened
    assert pool.rollbacks == 0
    assert pool.open == 0
    assert not committed.is_set()

asyncio.run(test_cancel_after_commit_keeps_the_write())`,
      explanation:
        "Executable, appended to the fixture above. Move commit() inside the try in transaction() and this test fails with RuntimeError: the boundary tried to roll back a transaction that had already committed.",
    },
    {
      type: "text",
      content:
        "7. Make the retry safe. Because the outcome after a cancellation can be unknown, the operation must be safe to repeat. Give each logical operation a request id chosen by the client and reused on every retry, and record that id in the same transaction as the effect, under a unique constraint. A retry whose id is already recorded changes nothing and returns the original result. Recording the id in a separate transaction reopens the gap: the effect can commit while the record does not. Duplicate Writes: The Phantom POST covers idempotency keys in depth; the new point here is that cancellation is one of the most common ways to produce the retry.",
    },
    {
      type: "code",
      language: "python",
      code: `# Illustrative. The retry-safe version of the rancher's transfer.
async def transfer(pool, request_id: str, account: str, amount: int) -> bool:
    async with transaction(pool) as conn:
        if await conn.seen(request_id):       # already applied: do nothing
            return False
        await conn.debit(account, amount)
        await conn.record(request_id)         # same transaction as the debit
    return True

# The app keeps request_id across retries, so tapping Retry after a
# cancellation finds "req-7" already recorded and moves no more money.`,
      explanation:
        "Illustrative. The same shape the Proving Grounds asks for with deposit(): the id and the effect commit together or not at all, so a retry after an ambiguous cancellation is credited at most once.",
    },
    {
      type: "text",
      content:
        "8. Cleanup during cancellation, and what fakes can't prove. Cleanup code runs while the task is being cancelled, so keep it short and certain: release, roll back, close. If a cleanup step must finish even if the task is cancelled again, asyncio.shield() protects the awaited operation from the outer cancellation, but use it sparingly, because a shielded step that hangs holds up shutdown. And know what your tests prove. A fake shows that your code makes the right decisions: rollback before commit, none after, release always. Only a test against a real database connection shows that the server actually rolls back an uncommitted transaction when the client disappears, and how your driver behaves when a cancellation lands mid-protocol. Keep the fast fake tests for the logic, and add a few integration tests for the boundary itself.",
    },
    {
      type: "text",
      content:
        "9. Debrief. Cancelling a task stops the caller; it does not reverse effects that are already final. Know the states of a remote operation, and treat a cancellation after the request was sent as an unknown outcome. Remember that CancelledError is a BaseException: roll back and clean up in handlers that see it, and always re-raise. Roll back before commit, never after, and release on every path. Make retries idempotent with a request id written in the same transaction. When the Posse Falls Apart turns to what happens when several concurrent operations fail at once.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Cancellation stops waiting, not work. Design every operation so that a caller who gave up can safely try again.",
    },
  ],
  simulationId: "sim-cancellation-and-rollback",
  quizId: "quiz-cancellation-and-rollback",
  tags: [
    "cancellation",
    "transactions",
    "rollback",
    "idempotency",
    "ambiguous-outcomes",
  ],
  published: true,
  version: 1,
});
