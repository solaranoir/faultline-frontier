"""Deliver the Missing Update: stage 2 of the replicated store (issue 334).

Simulator assumptions: one primary commits writes in LSN order and is never behind;
each replica receives every entry exactly once, after the delay the test chooses,
possibly out of order; nothing is lost and nothing fails. Time moves only through
the supplied Scheduler. This models replication lag; it is not a database.
"""

import heapq
from collections.abc import Callable


class StaleReadError(Exception):
    """The replica did not reach the required LSN within the wait budget."""


class Scheduler:
    """Supplied: a deterministic clock with a queue of timed actions. Don't change it."""

    def __init__(self) -> None:
        self.now = 0.0
        self._queue: list[tuple[float, int, Callable[[], None]]] = []
        self._seq = 0

    def call_at(self, when: float, action: Callable[[], None]) -> None:
        if when < self.now:
            raise ValueError("cannot schedule in the past")
        heapq.heappush(self._queue, (when, self._seq, action))
        self._seq += 1

    def next_event(self) -> float | None:
        return self._queue[0][0] if self._queue else None

    def run_until(self, when: float) -> None:
        """Run every action due at or before `when`, in time order, then set now = when."""
        while self._queue and self._queue[0][0] <= when:
            at, _, action = heapq.heappop(self._queue)
            self.now = at
            action()
        self.now = max(self.now, when)


class LaggingStore:
    def __init__(
        self, scheduler: Scheduler, replica_names: list[str], delay: Callable[[str, int], float]
    ) -> None:
        if not replica_names or len(set(replica_names)) != len(replica_names):
            raise ValueError("replica names must be non-empty and unique")
        self.scheduler = scheduler
        self.delay = delay
        self.lsn = 0
        self._primary: dict[str, str] = {}
        self._applied = {name: 0 for name in replica_names}
        self._data: dict[str, dict[str, str]] = {name: {} for name in replica_names}
        self._buffer: dict[str, dict[int, tuple[str, str]]] = {name: {} for name in replica_names}

    def write(self, key: str, value: str) -> int:
        delays = {name: self.delay(name, self.lsn + 1) for name in self._applied}
        if any(d < 0 for d in delays.values()):
            raise ValueError("delays must not be negative")
        self.lsn += 1
        lsn = self.lsn
        self._primary[key] = value
        for name, d in delays.items():
            self.scheduler.call_at(
                self.scheduler.now + d, lambda n=name: self._receive(n, lsn, key, value)
            )
        return lsn

    def _receive(self, name: str, lsn: int, key: str, value: str) -> None:
        buffer = self._buffer[name]
        buffer[lsn] = (key, value)
        while self._applied[name] + 1 in buffer:  # apply strictly in LSN order
            k, v = buffer.pop(self._applied[name] + 1)
            self._data[name][k] = v
            self._applied[name] += 1

    def applied(self, name: str) -> int:
        return self._applied[name]

    def primary_value(self, key: str) -> str | None:
        return self._primary.get(key)

    def replica_value(self, name: str, key: str) -> str | None:
        return self._data[name].get(key)

    def read(self, name: str, key: str, min_lsn: int = 0, timeout: float = 0.0) -> str | None:
        if name not in self._applied:
            raise ValueError(f"unknown replica {name!r}")
        if type(min_lsn) is not int or not 0 <= min_lsn <= self.lsn:
            raise ValueError(f"min_lsn must be an int between 0 and {self.lsn}")
        if timeout < 0:
            raise ValueError("timeout must not be negative")
        deadline = self.scheduler.now + timeout
        while self._applied[name] < min_lsn:
            nxt = self.scheduler.next_event()
            if nxt is None or nxt > deadline:
                self.scheduler.run_until(deadline)
                raise StaleReadError(f"{name} at LSN {self._applied[name]}, needed {min_lsn}")
            self.scheduler.run_until(nxt)
        return self._data[name].get(key)
