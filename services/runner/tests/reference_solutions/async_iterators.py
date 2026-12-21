from collections.abc import AsyncIterator
from contextlib import aclosing
from typing import Any


async def readings(station: Any, start: int = 0) -> AsyncIterator[dict]:
    conn = await station.connect(start)
    try:
        while True:
            page = await conn.next_page()
            if not page:
                return
            for record in page:
                yield record
    finally:
        conn.close()


async def take(stream: AsyncIterator[dict], n: int) -> list[dict]:
    taken: list[dict] = []
    async with aclosing(stream) as records:
        if n <= 0:
            return taken
        async for record in records:
            taken.append(record)
            if len(taken) >= n:
                break
    return taken


async def follow(station: Any, *, reconnects: int) -> AsyncIterator[dict]:
    checkpoint = 0
    failures = 0
    while True:
        try:
            async with aclosing(readings(station, checkpoint)) as records:
                async for record in records:
                    if record["id"] < checkpoint:
                        continue  # resent after a reconnection
                    checkpoint = record["id"] + 1
                    yield record
            return
        except ConnectionError:
            failures += 1
            if failures > reconnects:
                raise
