"""Place the Keys: a consistent-hash ring (issue 324).

Ring rules: positions are 64-bit integers from point(label); node "n" owns the
points of labels "n#0" .. "n#<vnodes-1>". A key belongs to the first point at or
after its own position, clockwise (an exact match belongs to that point), and
wraps to the lowest point past the top. Two points at the same position are
ordered by node name, so the lower name owns the shared position.
"""

import bisect
import hashlib
from collections.abc import Callable, Iterable


def point(label: str) -> int:
    """Supplied: a stable 64-bit position. Never use hash(): it changes per process."""
    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:8], "big")


class HashRing:
    def __init__(
        self, nodes: Iterable[str], vnodes: int = 100, position: Callable[[str], int] = point
    ) -> None:
        names = list(nodes)
        if not names:
            raise ValueError("a ring needs at least one node")
        if any(not isinstance(name, str) or not name for name in names):
            raise ValueError("node names must be non-empty strings")
        if len(set(names)) != len(names):
            raise ValueError("node names must be unique")
        if type(vnodes) is not int or vnodes < 1:
            raise ValueError("vnodes must be an int of at least 1")
        self.nodes = tuple(sorted(names))
        self.vnodes = vnodes
        self._position = position
        self._ring = sorted(
            (position(f"{name}#{i}"), name) for name in names for i in range(vnodes)
        )
        self._points = [p for p, _ in self._ring]

    def owner(self, key: str) -> str:
        index = bisect.bisect_left(self._points, self._position(key))
        return self._ring[index % len(self._ring)][1]

    def preference_list(self, key: str, n: int) -> list[str]:
        """The first n distinct nodes clockwise from the key: its replica set."""
        if type(n) is not int or not 1 <= n <= len(self.nodes):
            raise ValueError("n must be an int between 1 and the number of nodes")
        start = bisect.bisect_left(self._points, self._position(key))
        chosen: list[str] = []
        for step in range(len(self._ring)):
            name = self._ring[(start + step) % len(self._ring)][1]
            if name not in chosen:
                chosen.append(name)
                if len(chosen) == n:
                    break
        return chosen

    def with_node(self, name: str) -> "HashRing":
        if name in self.nodes:
            raise ValueError(f"{name} is already in the ring")
        return HashRing([*self.nodes, name], self.vnodes, self._position)

    def without_node(self, name: str) -> "HashRing":
        if name not in self.nodes:
            raise ValueError(f"{name} is not in the ring")
        return HashRing([n for n in self.nodes if n != name], self.vnodes, self._position)


def moved_keys(
    before: HashRing, after: HashRing, keys: Iterable[str]
) -> dict[str, tuple[str, str]]:
    """Keys whose owner changed, as {key: (old owner, new owner)}. Ownership only: no data moves."""
    return {
        key: (before.owner(key), after.owner(key))
        for key in keys
        if before.owner(key) != after.owner(key)
    }
