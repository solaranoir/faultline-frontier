import asyncio
from collections.abc import Callable


class TrailGateway:
    """Calls a blocking lookup from async code without stalling the event loop.

    lookup(key) is ordinary synchronous code (a legacy driver): it blocks
    while it works. At most max_threads lookups may run at the same time.
    """

    def __init__(self, lookup: Callable[[str], str], max_threads: int) -> None:
        self._lookup = lookup
        self._max_threads = max_threads

    async def fetch(self, key: str) -> str:
        """Return lookup(key), keeping the event loop free while it runs.

        Errors from lookup reach the caller. A cancelled caller stops waiting,
        but its lookup keeps running in its thread until it returns, and it
        still counts against max_threads until then.
        """
        pass
