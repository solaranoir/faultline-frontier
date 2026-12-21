from contextlib import asynccontextmanager


@asynccontextmanager
async def transaction(pool):
    conn = await pool.acquire()
    try:
        await conn.begin()
        try:
            yield conn
        except BaseException:
            await conn.rollback()
            raise
        await conn.commit()
    finally:
        pool.release(conn)


async def deposit(pool, request_id: str, account: str, amount: int) -> bool:
    async with transaction(pool) as conn:
        if await conn.seen(request_id):
            return False
        await conn.credit(account, amount)
        await conn.record(request_id)
    return True
