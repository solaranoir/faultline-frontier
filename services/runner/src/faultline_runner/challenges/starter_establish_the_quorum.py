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
        # TODO: validate (see the instructions), then keep the replicas, w and r.
        raise NotImplementedError

    def put(self, key: str, value: str) -> tuple[int, int]:
        # TODO: take the key's next version (even if this write fails), apply it to
        # every replica that is up, and return (version, acks), or raise QuorumError.
        raise NotImplementedError

    def get(self, key: str) -> str | None:
        # TODO: ask the first r replicas that are up; compare versions, never values.
        raise NotImplementedError
