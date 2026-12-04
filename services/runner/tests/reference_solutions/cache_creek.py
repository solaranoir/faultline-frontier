"""Reference solution for challenge-cache-creek."""

import asyncio
import random


class AsyncCache:
    def __init__(
        self, clock, ttl: float, jitter: float = 0.0, rng=random.random, max_fetches: int = 4
    ):
        self.clock = clock
        self.ttl = ttl
        self.jitter = jitter
        self.rng = rng
        self.max_fetches = max_fetches
        self.values = {}
        self.inflight = {}
        self._slots = None

    async def get(self, key, fetcher):
        entry = self.values.get(key)
        if entry is not None and self.clock() < entry[1]:
            return entry[0]
        task = self.inflight.get(key)
        if task is None:
            task = asyncio.create_task(self._fetch(key, fetcher))
            self.inflight[key] = task
        return await asyncio.shield(task)

    async def _fetch(self, key, fetcher):
        if self._slots is None:
            self._slots = asyncio.Semaphore(self.max_fetches)
        try:
            async with self._slots:
                value = await fetcher()
            expires_at = self.clock() + self.ttl + self.jitter * self.rng()
            self.values[key] = (value, expires_at)
            return value
        finally:
            self.inflight.pop(key, None)
