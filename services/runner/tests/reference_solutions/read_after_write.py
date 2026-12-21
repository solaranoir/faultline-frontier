import asyncio
from collections.abc import Awaitable, Callable
from typing import Any


class Store:
    """One copy of the data: key -> (value, version). Counts its reads."""

    def __init__(self) -> None:
        self.data: dict[str, tuple[Any, int]] = {}
        self.reads = 0

    def get(self, key: str) -> tuple[Any, int]:
        self.reads += 1
        return self.data.get(key, (None, 0))


class ReplicatedDatabase:
    """A primary and one replica (provided; don't change it).

    Writes commit on the primary. The replica only receives them when
    catch_up() is called, so tests decide exactly how far it lags.
    """

    def __init__(self) -> None:
        self.primary = Store()
        self.replica = Store()
        self._pending: list[tuple[str, Any, int]] = []

    def write(self, key: str, value: Any) -> int:
        version = self.primary.data.get(key, (None, 0))[1] + 1
        self.primary.data[key] = (value, version)
        self._pending.append((key, value, version))
        return version

    def catch_up(self) -> None:
        for key, value, version in self._pending:
            self.replica.data[key] = (value, version)
        self._pending.clear()


class Session:
    """One user's session, promising read-your-writes."""

    def __init__(self, db: ReplicatedDatabase) -> None:
        self.db = db
        self._written: dict[str, int] = {}

    def write(self, key: str, value: Any) -> int:
        version = self.db.write(key, value)
        self._written[key] = version
        return version

    def read(self, key: str) -> Any:
        """Return the value of key that this session is allowed to see.

        Read the replica when it already has the version this session last
        wrote for key, or when this session never wrote key. Otherwise read
        the primary. Reads that don't need the primary must not use it.
        """
        needed = self._written.get(key)
        # Look at the replica's version directly: this check is not a read.
        if needed is not None and self.db.replica.data.get(key, (None, 0))[1] < needed:
            return self.db.primary.get(key)[0]
        return self.db.replica.get(key)[0]


async def eventually(
    check: Callable[[], Awaitable[bool]],
    *,
    timeout: float = 1.0,
    interval: float = 0.01,
) -> None:
    """Poll check() until it returns True, for at most `timeout` seconds.

    Check once straight away, then wait `interval` between checks. Return
    as soon as check() is True; raise TimeoutError if it never is. Raise
    ValueError if timeout or interval is not greater than 0.
    """
    if not timeout > 0 or not interval > 0:
        raise ValueError("timeout and interval must be greater than 0")
    async with asyncio.timeout(timeout):
        while not await check():
            await asyncio.sleep(interval)
