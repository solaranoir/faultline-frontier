import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for No Taking It Back: Cancellation, Commit, and Rollback (issue 322): transaction boundaries and idempotent retries. */
export const cancellationAndRollbackChallenge = CodingChallengeSchema.parse({
  id: "challenge-cancellation-and-rollback",
  title: "No Taking It Back: Commit, Roll Back, Retry Once",
  description:
    "Write a transaction boundary that rolls back on cancellation before commit, never after it, and a deposit that is safe to retry when the outcome is unknown.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode:
    'from contextlib import asynccontextmanager\n\n\n@asynccontextmanager\nasync def transaction(pool):\n    """Run the body of an `async with` block in one database transaction.\n\n    pool.acquire() (awaitable) gives a connection; pool.release(conn) returns it.\n    A connection has awaitable begin(), commit() and rollback().\n\n    - Acquire a connection and begin() before the body runs; yield the connection.\n    - If the body finishes normally, commit().\n    - If the body raises anything, including CancelledError, roll back and\n      re-raise it unchanged.\n    - Once commit() has started, never roll back: the server may already\n      have applied it.\n    - Always release the connection, on every path.\n    """\n    yield  # replace with your implementation\n\n\nasync def deposit(pool, request_id: str, account: str, amount: int) -> bool:\n    """Credit `amount` to `account` exactly once per request_id.\n\n    Inside one transaction(pool): if conn.seen(request_id) (awaitable) is True,\n    change nothing and return False. Otherwise await conn.credit(account, amount)\n    and conn.record(request_id), and return True once the transaction commits.\n    A caller that retries with the same request_id must never be credited twice.\n    """\n    pass\n',
  instructions:
    "Implement two pieces against the fake database the tests provide: pool.acquire() (awaitable) returns a connection and pool.release(conn) returns it; a connection has awaitable begin(), commit(), rollback(), credit(account, amount), record(request_id) and seen(request_id). transaction(pool) is an async context manager: acquire a connection, begin(), and yield it. If the body finishes normally, commit(). If the body raises anything, including CancelledError, roll back and re-raise it unchanged. Once commit() has started, never roll back: the fake applies the writes before it acknowledges, as a real server may. Release the connection on every path. deposit(pool, request_id, account, amount) runs inside transaction(pool): if seen(request_id) is True it changes nothing and returns False; otherwise it credits the account, records request_id, and returns True after the commit. A retry with the same request_id must never credit twice. Do not change the signatures.",
  expectedFunction: "transaction",
  hints: [
    "CancelledError is a BaseException, not an Exception: except Exception misses it.",
    "Keep commit() outside the try that rolls back, so a cancellation during commit is never followed by rollback().",
    "Put pool.release(conn) in an outer finally.",
    "The request id is recorded in the same transaction as the credit, so both commit together or neither does.",
  ],
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    {
      id: "commit",
      name: "Commits on success",
      description:
        "A body that finishes normally commits once, never rolls back, and releases the connection.",
      visibility: "public",
      testId: "tx_commits_on_success",
      points: 15,
    },
    {
      id: "error",
      name: "Rolls back on error",
      description:
        "A body that raises ValueError rolls back, the error reaches the caller unchanged, and the connection is released.",
      visibility: "public",
      testId: "tx_rolls_back_on_error",
      points: 15,
    },
    {
      id: "before",
      name: "Cancelled before commit",
      description:
        "Cancelling while the body waits before commit rolls back the pending write, releases the connection and propagates CancelledError.",
      visibility: "public",
      testId: "tx_cancel_before_commit_rolls_back",
      points: 20,
    },
    {
      id: "after",
      name: "Cancelled after commit",
      description:
        "Cancelling while the commit's acknowledgement is slow leaves the committed write in place, never calls rollback() and propagates CancelledError.",
      visibility: "public",
      testId: "tx_cancel_after_commit_keeps_the_write",
      points: 20,
    },
    {
      id: "idempotent",
      name: "One credit per request",
      description:
        "Depositing twice with the same request id credits once; a new id credits again.",
      visibility: "public",
      testId: "deposit_is_idempotent",
      points: 15,
    },
    {
      id: "ambiguous",
      name: "Safe retry after an unknown outcome",
      description:
        "A deposit cancelled after its commit was applied, then retried with the same id, is credited exactly once.",
      visibility: "hidden",
      testId: "deposit_retry_after_ambiguous_commit",
      points: 15,
    },
  ],
  tags: ["cancellation", "transactions", "rollback", "idempotency", "asyncio"],
});
