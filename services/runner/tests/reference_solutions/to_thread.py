import asyncio
from collections.abc import Callable


class TrailGateway:
    """Calls a blocking lookup from async code without stalling the event loop."""

    def __init__(self, lookup: Callable[[str], str], max_threads: int) -> None:
        self._lookup = lookup
        self._slots = asyncio.Semaphore(max_threads)

    async def fetch(self, key: str) -> str:
        await self._slots.acquire()
        # The slot belongs to the thread, not to this caller: cancelling the
        # caller can't stop the thread, so release only when the thread is done.
        work = asyncio.ensure_future(asyncio.to_thread(self._lookup, key))

        def done(future: asyncio.Future) -> None:
            self._slots.release()
            if not future.cancelled():
                future.exception()  # retrieved: a cancelled caller won't read it

        work.add_done_callback(done)
        return await asyncio.shield(work)
