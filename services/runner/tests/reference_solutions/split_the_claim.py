"""Split the Claim: route a hot key across partitions without losing track of it."""

import hashlib
from collections.abc import Mapping


def point(text: str) -> int:
    """A stable 64-bit position for text (never the built-in hash(), which changes per process)."""
    return int.from_bytes(hashlib.sha256(text.encode()).digest()[:8], "big")


def _count(value: object, minimum: int) -> bool:
    return type(value) is int and value >= minimum


def drain_seconds(loads: Mapping[int, int], workers: int, rate: float) -> float:
    """Analytical model: worker p % workers owns partition p and drains at rate events/s."""
    if not _count(workers, 1):
        raise ValueError("workers must be an int of at least 1")
    if type(rate) not in (int, float) or not rate > 0:
        raise ValueError("rate must be a positive number")
    per_worker: dict[int, int] = {}
    for partition, events in loads.items():
        per_worker[partition % workers] = per_worker.get(partition % workers, 0) + events
    return max(per_worker.values(), default=0) / rate


def hot_keys(counts: Mapping[str, int], share: float) -> list[str]:
    """Keys carrying at least share of all events, busiest first, ties by key."""
    if type(share) not in (int, float) or not 0 < share <= 1:
        raise ValueError("share must be a number in (0, 1]")
    total = sum(counts.values())
    if total == 0:
        return []
    found = [key for key, n in counts.items() if n / total >= share]
    return sorted(found, key=lambda key: (-counts[key], key))


class Router:
    """Routes (key, event_id) to a partition; hot keys are split over salts chosen by event id."""

    def __init__(self, partitions: int, hot: Mapping[str, int] | None = None) -> None:
        if not _count(partitions, 1):
            raise ValueError("partitions must be an int of at least 1")
        hot = dict(hot or {})
        for key, salts in hot.items():
            if not isinstance(key, str) or not key:
                raise ValueError("hot keys must be non-empty strings")
            if not _count(salts, 2):
                raise ValueError("a hot key needs an int of at least 2 salts")
        self.partitions = partitions
        self._hot = hot

    def salted_key(self, key: str, event_id: str) -> str:
        salts = self._hot.get(key)
        if salts is None:
            return key
        return f"{key}#{point(event_id) % salts}"

    def partition(self, key: str, event_id: str) -> int:
        return point(self.salted_key(key, event_id)) % self.partitions

    def read_keys(self, key: str) -> list[str]:
        salts = self._hot.get(key)
        return [key] if salts is None else [f"{key}#{i}" for i in range(salts)]

    def read_partitions(self, key: str) -> list[int]:
        return sorted({point(k) % self.partitions for k in self.read_keys(key)})

    def effective_partitions(self, key: str) -> int:
        return len(self.read_partitions(key))

    def keeps_order(self, key: str) -> bool:
        return key not in self._hot
