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
    def __init__(self, scheduler: Scheduler, replica_names: list[str],
                 delay: Callable[[str, int], float]) -> None:
        # TODO: one primary and one independent copy per replica name.
        raise NotImplementedError

    def write(self, key: str, value: str) -> int:
        # TODO: commit on the primary, schedule delivery to every replica, return the LSN.
        raise NotImplementedError

    def applied(self, name: str) -> int:
        raise NotImplementedError

    def primary_value(self, key: str) -> str | None:
        raise NotImplementedError

    def replica_value(self, name: str, key: str) -> str | None:
        raise NotImplementedError

    def read(self, name: str, key: str, min_lsn: int = 0, timeout: float = 0.0) -> str | None:
        # TODO: a version barrier with bounded waiting. Never return data from behind min_lsn.
        raise NotImplementedError
