"""Recover the Replicas: a cumulative replication-recovery exercise (issue 324).

Simulator contract, all in memory:
- Availability: a replica is up or down. A down replica applies nothing, answers
  nothing and is left alone by repair; recover() brings it back exactly as it was.
- Acceptance: the coordinator knows who is up. A write needs at least w replicas
  up; otherwise it is refused before anything is applied, and uses no version.
  An accepted write is applied to, and acknowledged by, every replica that is up.
- Versions: one coordinator numbers each key's writes 1, 2, 3, ... A delete is a
  write of a tombstone (value None).
- Repair: anti_entropy() compares the replicas that are up. For each key, the
  newest version wins. A copy that is absent is "missing"; an older one is
  "stale"; each copy written counts once. Two different records under the newest
  version are a conflict: reported, never settled by looking at values.
- Convergence: every replica is up and all hold identical data.
"""

from dataclasses import dataclass, field


class QuorumError(Exception):
    """Fewer replicas are up than the write quorum needs."""


@dataclass(frozen=True)
class Record:
    version: int
    value: str | None  # None marks a tombstone


@dataclass
class Replica:
    name: str
    up: bool = True
    data: dict[str, Record] = field(default_factory=dict)


@dataclass
class RecoveryReport:
    missing: int = 0
    stale: int = 0
    conflicts: list[str] = field(default_factory=list)  # sorted keys

    @property
    def repairs(self) -> int:
        return self.missing + self.stale


class Cluster:
    def __init__(self, names: list[str], w: int) -> None:
        # TODO: validate (ValueError): names non-empty, unique, non-empty strings; w an int
        # from 1 to len(names), not a bool. self.replicas = {name: Replica(name)}.
        raise NotImplementedError

    def write(self, key: str, value: str) -> tuple[int, int]:
        # TODO: QuorumError (and nothing applied, no version used) if fewer than w are up;
        # otherwise the key's next version on every replica that is up. Return (version, acks).
        raise NotImplementedError

    def delete(self, key: str) -> tuple[int, int]:
        raise NotImplementedError  # TODO: a write of a tombstone

    def fail(self, name: str) -> None:
        raise NotImplementedError  # TODO: ValueError for an unknown name

    def recover(self, name: str) -> None:
        raise NotImplementedError  # TODO: back up, exactly as it was: no repair yet

    def read(self, name: str, key: str) -> str | None:
        raise NotImplementedError  # TODO: one replica's value; None if absent or deleted; QuorumError if down

    def force(self, name: str, key: str, record: Record) -> None:
        """Supplied for tests: place a record directly, as a partitioned writer might have."""
        self.replicas[name].data[key] = record
        # TODO: make sure later writes to key get a higher version than record.version.

    def anti_entropy(self) -> RecoveryReport:
        # TODO: repair the replicas that are up, as the contract above says.
        raise NotImplementedError

    def converged(self) -> bool:
        raise NotImplementedError  # TODO
