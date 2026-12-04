import asyncio


class Overloaded(Exception):
    """Raised when a request arrives while the client is at its current limit."""


class AdaptiveClient:
    def __init__(self, call, initial_limit=10, minimum_limit=2, maximum_limit=50, timeout=1.0):
        self.call = call  # async def call(*args) -> result: the unreliable dependency
        self.limit = initial_limit
        self.minimum_limit = minimum_limit
        self.maximum_limit = maximum_limit
        self.timeout = timeout  # seconds; a timeout means the dependency is overloaded
        self.in_flight = 0

    async def request(self, *args):
        """Call the dependency, adapting the limit to how it responds.

        - If in_flight >= limit, raise Overloaded at once (nothing is called).
        - Otherwise run `await self.call(*args)` with a limit of self.timeout seconds.
        - Success: return the result; the limit grows by 1, up to maximum_limit.
        - Timeout (the call ran past self.timeout, or raised TimeoutError itself):
          the limit halves (limit // 2), down to minimum_limit; raise TimeoutError.
        - Any other exception, or cancellation: the limit is unchanged; let it propagate.
        - In every case the request stops counting as in flight when it ends.
        - Lowering the limit never cancels requests that are already running.
        """
        pass
