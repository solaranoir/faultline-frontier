"""Place the Keys: a consistent-hash ring (issue 324).

Ring rules: positions are 64-bit integers from point(label); node "n" owns the
points of labels "n#0" .. "n#<vnodes-1>". A key belongs to the first point at or
after its own position, clockwise (an exact match belongs to that point), and
wraps to the lowest point past the top. Two points at the same position are
ordered by node name, so the lower name owns the shared position.
"""

import bisect  # noqa: F401  (bisect_left finds the first point at or after a position)
import hashlib
from collections.abc import Callable, Iterable


def point(label: str) -> int:
    """Supplied: a stable 64-bit position. Never use hash(): it changes per process."""
    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:8], "big")


class HashRing:
    def __init__(self, nodes: Iterable[str], vnodes: int = 100,
                 position: Callable[[str], int] = point) -> None:
        # TODO: validate (ValueError): at least one node; names are non-empty, unique
        # strings; vnodes is an int >= 1 (not a bool).
        # TODO: self.nodes = the names, sorted, as a tuple; build the sorted ring of
        # (position(f"{name}#{i}"), name) points.
        raise NotImplementedError

    def owner(self, key: str) -> str:
        # TODO: the first point at or after position(key), wrapping past the top.
        raise NotImplementedError

    def preference_list(self, key: str, n: int) -> list[str]:
        # TODO: the first n distinct nodes clockwise from the key (ValueError for a bad n).
        raise NotImplementedError

    def with_node(self, name: str) -> "HashRing":
        # TODO: a new ring with one more node (ValueError if it's already there).
        raise NotImplementedError

    def without_node(self, name: str) -> "HashRing":
        # TODO: a new ring without the node (ValueError if it isn't there).
        raise NotImplementedError


def moved_keys(before: HashRing, after: HashRing, keys: Iterable[str]) -> dict[str, tuple[str, str]]:
    # TODO: {key: (old owner, new owner)} for every key whose owner changed.
    raise NotImplementedError
