import asyncio
from typing import Any

HANG = "hang"  # a scripted fault: the call never returns


class Faults:
    """Deterministic fault injection for one fake dependency (provided).

    script(*outcomes) makes the next calls fail exactly as listed: an
    exception instance is raised, HANG never returns. outage(outcome)
    fails every call until heal(). Calls with no fault behave normally.
    """

    def __init__(self) -> None:
        self._queue: list[Any] = []
        self._outage: Any = None

    def script(self, *outcomes: Any) -> None:
        self._queue.extend(outcomes)

    def outage(self, outcome: Any) -> None:
        self._outage = outcome

    def heal(self) -> None:
        self._queue.clear()
        self._outage = None

    async def apply(self) -> None:
        outcome = self._queue.pop(0) if self._queue else self._outage
        if outcome == HANG:
            await asyncio.Event().wait()
        elif isinstance(outcome, BaseException):
            raise outcome


class FakeCache:
    """An in-memory stand-in for Redis (provided)."""

    def __init__(self) -> None:
        self.faults = Faults()
        self.data: dict[str, Any] = {}

    async def get(self, key: str) -> Any:
        await self.faults.apply()
        return self.data.get(key)

    async def set(self, key: str, value: Any) -> None:
        await self.faults.apply()
        self.data[key] = value


class FakeDatabase:
    """An in-memory stand-in for PostgreSQL, the source of truth (provided)."""

    def __init__(self, rows: dict[int, dict]) -> None:
        self.faults = Faults()
        self.rows = rows
        self.reads = 0

    async def load(self, user_id: int) -> dict:
        await self.faults.apply()
        self.reads += 1
        return self.rows[user_id]


class ProfileReader:
    """Read-through cache in front of the database, degrading when the cache fails."""

    def __init__(self, cache: FakeCache, db: FakeDatabase, *, cache_timeout: float = 0.05) -> None:
        self.cache = cache
        self.db = db
        self.cache_timeout = cache_timeout
        self.degraded = 0

    async def get(self, user_id: int) -> dict:
        """Return the profile for user_id.

        - Ask the cache first (key f"profile:{user_id}"), waiting at most
          cache_timeout. A hit is returned without touching the database.
        - On a miss, load from the database, then store the profile in the
          cache (also within cache_timeout).
        - If any cache call raises ConnectionError or times out, add 1 to
          self.degraded and carry on without the cache: the request still
          succeeds from the database.
        - Every other exception (from the cache or the database) and
          cancellation reach the caller unchanged. Never invent a profile.
        """
        key = f"profile:{user_id}"
        cache_ok = True
        try:
            async with asyncio.timeout(self.cache_timeout):
                cached = await self.cache.get(key)
        except (ConnectionError, TimeoutError):
            self.degraded += 1
            cache_ok = False
            cached = None
        if cached is not None:
            return cached
        profile = await self.db.load(user_id)
        if cache_ok:
            try:
                async with asyncio.timeout(self.cache_timeout):
                    await self.cache.set(key, profile)
            except (ConnectionError, TimeoutError):
                self.degraded += 1
        return profile
