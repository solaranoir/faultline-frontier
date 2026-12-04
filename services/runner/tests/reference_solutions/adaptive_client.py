"""Reference solution for challenge-adaptive-client."""

import asyncio


class Overloaded(Exception):
    """Raised when a request arrives while the client is at its current limit."""


class AdaptiveClient:
    def __init__(self, call, initial_limit=10, minimum_limit=2, maximum_limit=50, timeout=1.0):
        self.call = call
        self.limit = initial_limit
        self.minimum_limit = minimum_limit
        self.maximum_limit = maximum_limit
        self.timeout = timeout
        self.in_flight = 0

    async def request(self, *args):
        if self.in_flight >= self.limit:
            raise Overloaded(f"{self.in_flight} in flight, limit {self.limit}")
        self.in_flight += 1
        try:
            async with asyncio.timeout(self.timeout):
                result = await self.call(*args)
        except TimeoutError:
            self.limit = max(self.minimum_limit, self.limit // 2)
            raise
        else:
            self.limit = min(self.maximum_limit, self.limit + 1)
            return result
        finally:
            self.in_flight -= 1
