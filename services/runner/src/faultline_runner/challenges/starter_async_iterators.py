from collections.abc import AsyncIterator
from contextlib import aclosing  # noqa: F401  (you will want this)
from typing import Any


async def readings(station: Any, start: int = 0) -> AsyncIterator[dict]:
    """Stream records from station, one page at a time, as an async generator.

    - conn = await station.connect(start) opens a connection; conn.close()
      closes it. Close it on every exit: finished, failed or abandoned.
    - await conn.next_page() returns the next list of records (dicts with
      an "id"); an empty list means the stream is finished.
    - Fetch a page only when the consumer asks for more (pull-based).
    - A ConnectionError from next_page() propagates to the consumer, who
      keeps every record already yielded.
    """
    yield {}  # replace with your implementation


async def take(stream: AsyncIterator[dict], n: int) -> list[dict]:
    """Return the first n records of stream and close it straight away.

    Stopping early must still run the stream's cleanup before take() returns.
    """
    pass


async def follow(station: Any, *, reconnects: int) -> AsyncIterator[dict]:
    """Stream every record once, reconnecting after a ConnectionError.

    - Keep a checkpoint: the id after the last record delivered. Reconnect
      with readings(station, checkpoint).
    - A reconnected station may resend records you already delivered: skip
      any record whose id is below the checkpoint.
    - Allow at most `reconnects` reconnections in total; after that,
      re-raise the ConnectionError.
    """
    yield {}  # replace with your implementation
