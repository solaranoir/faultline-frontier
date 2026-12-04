import asyncio
import random


class AsyncCache:
    def __init__(
        self, clock, ttl: float, jitter: float = 0.0, rng=random.random, max_fetches: int = 4
    ):
        self.clock = clock  # call it for the current time in seconds
        self.ttl = ttl
        self.jitter = jitter
        self.rng = rng  # call it for a float in [0, 1)
        self.max_fetches = max_fetches
        self.values = {}  # key -> (value, expires_at)
        self.inflight = {}  # key -> the shared fetch task

    async def get(self, key, fetcher):
        """Return the value for key, calling `await fetcher()` only when needed.

        - A stored value is fresh while clock() < expires_at, where
          expires_at = (time it was stored) + ttl + jitter * rng(),
          with rng() called once per stored value.
        - Concurrent misses for one key share a single fetch.
        - If the fetch fails, every waiting caller gets the exception, nothing
          is stored, and the next get() fetches again.
        - Cancelling one caller must not cancel the fetch the others share.
        - At most max_fetches fetches run at once, across all keys.
        - When a fetch finishes, its key leaves self.inflight.
        """
        pass
