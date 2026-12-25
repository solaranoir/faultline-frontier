"""Split the Claim: route a hot key across partitions without losing track of it.

Contract (read it all before you start):

drain_seconds(loads, workers, rate)
    An analytical model, not a measurement. loads maps partition -> events waiting.
    Worker p % workers owns partition p and drains everything it owns at rate
    events per second. Return the time until the busiest worker is done (0.0 for
    no loads). ValueError unless workers is an int >= 1 and rate a positive number
    (bools are not numbers here).

hot_keys(counts, share)
    Keys whose share of all events is at least share, busiest first, ties by key.
    [] when there are no events. ValueError unless share is a number in (0, 1].

Router(partitions, hot=None)
    hot maps a hot key -> number of salts. ValueError unless partitions is an int
    >= 1, every hot key is a non-empty string and every salt count an int >= 2.
    salted_key(key, event_id): an ordinary key is unchanged; a hot key becomes
        f"{key}#{point(event_id) % salts}", so a retried event lands in the same place.
    partition(key, event_id): point(salted key) % partitions.
    read_keys(key): every key a reader must visit: [key], or all salted keys in order.
    read_partitions(key): the distinct partitions those keys live on, sorted.
    effective_partitions(key): how many distinct partitions that is (salts collide).
    keeps_order(key): False for a hot key, whose events no longer share one partition.
"""

import hashlib
from collections.abc import Mapping


def point(text: str) -> int:
    """A stable 64-bit position for text (never the built-in hash(), which changes per process)."""
    return int.from_bytes(hashlib.sha256(text.encode()).digest()[:8], "big")


def drain_seconds(loads: Mapping[int, int], workers: int, rate: float) -> float:
    raise NotImplementedError


def hot_keys(counts: Mapping[str, int], share: float) -> list[str]:
    raise NotImplementedError


class Router:
    def __init__(self, partitions: int, hot: Mapping[str, int] | None = None) -> None:
        raise NotImplementedError

    def salted_key(self, key: str, event_id: str) -> str:
        raise NotImplementedError

    def partition(self, key: str, event_id: str) -> int:
        raise NotImplementedError

    def read_keys(self, key: str) -> list[str]:
        raise NotImplementedError

    def read_partitions(self, key: str) -> list[int]:
        raise NotImplementedError

    def effective_partitions(self, key: str) -> int:
        raise NotImplementedError

    def keeps_order(self, key: str) -> bool:
        raise NotImplementedError
