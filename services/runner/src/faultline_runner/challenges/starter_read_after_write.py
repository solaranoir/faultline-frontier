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
        """Keep db, and remember the newest version this session wrote per key."""
        pass

    def write(self, key: str, value: Any) -> int:
        """Write through db, remember the version, and return it."""
        pass

    def read(self, key: str) -> Any:
        """Return the value of key that this session is allowed to see.

        Read the replica when it already has the version this session last
        wrote for key, or when this session never wrote key. Otherwise read
        the primary. Reads that don't need the primary must not use it.
        """
        pass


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
    pass
