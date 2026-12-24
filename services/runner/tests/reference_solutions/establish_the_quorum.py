"""Establish the Quorum: stage 1 of the replicated store (issue 334).

Simulator assumptions: one coordinator assigns versions; the replica list and its
order are fixed; a replica that is up applies a write immediately and keeps it;
a replica that is down neither applies writes nor answers reads. Nothing here is
durable or linearizable: stage 3 shows why.
"""

from dataclasses import dataclass, field


class QuorumError(Exception):
    """Fewer replicas answered than the quorum requires."""


class ConflictError(Exception):
    """Replicas hold different values under the same version."""


@dataclass(frozen=True)
class Stamped:
    version: int
    value: str


@dataclass
class Replica:
    name: str
    up: bool = True
    data: dict[str, Stamped] = field(default_factory=dict)


class QuorumStore:
    """A single coordinator over independent replicas: a teaching model, not a database."""

    def __init__(self, replicas: list[Replica], w: int, r: int) -> None:
        n = len(replicas)
        if n == 0:
            raise ValueError("at least one replica is required")
        if len({replica.name for replica in replicas}) != n:
            raise ValueError("replica names must be unique")
        for label, size in (("w", w), ("r", r)):
            if type(size) is not int or not 1 <= size <= n:
                raise ValueError(f"{label} must be an int between 1 and {n}")
        if r + w <= n:
            raise ValueError(f"r + w must exceed {n} so every read meets every write")
        self.replicas = replicas
        self.w = w
        self.r = r
        self._issued: dict[str, int] = {}

    def put(self, key: str, value: str) -> tuple[int, int]:
        version = self._issued.get(key, 0) + 1
        self._issued[key] = version  # used even if the write fails: never reissue it
        acks = 0
        for replica in self.replicas:
            if replica.up:
                replica.data[key] = Stamped(version, value)
                acks += 1
        if acks < self.w:
            raise QuorumError(f"version {version}: {acks} of {self.w} acknowledgments")
        return version, acks

    def get(self, key: str) -> str | None:
        answering = [replica for replica in self.replicas if replica.up][: self.r]
        if len(answering) < self.r:
            raise QuorumError(f"{len(answering)} of {self.r} replicas answered")
        found = [replica.data[key] for replica in answering if key in replica.data]
        if not found:
            return None
        newest = max(stamped.version for stamped in found)
        values = {stamped.value for stamped in found if stamped.version == newest}
        if len(values) > 1:
            raise ConflictError(f"version {newest} holds {sorted(values)}")
        return values.pop()
