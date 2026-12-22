from contextlib import asynccontextmanager


@asynccontextmanager
async def transaction(pool):
    """Run the body of an `async with` block in one database transaction.

    pool.acquire() (awaitable) gives a connection; pool.release(conn) returns it.
    A connection has awaitable begin(), commit() and rollback().

    - Acquire a connection and begin() before the body runs; yield the connection.
    - If the body finishes normally, commit().
    - If the body raises anything, including CancelledError, roll back and
      re-raise it unchanged.
    - Once commit() has started, never roll back: the server may already
      have applied it.
    - Always release the connection, on every path.
    """
    yield  # replace with your implementation


async def deposit(pool, request_id: str, account: str, amount: int) -> bool:
    """Credit `amount` to `account` exactly once per request_id.

    Inside one transaction(pool): if conn.seen(request_id) (awaitable) is True,
    change nothing and return False. Otherwise await conn.credit(account, amount)
    and conn.record(request_id), and return True once the transaction commits.
    A caller that retries with the same request_id must never be credited twice.
    """
    pass
