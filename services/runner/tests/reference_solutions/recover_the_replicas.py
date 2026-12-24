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
        names = list(names)
        if (
            not names
            or any(not isinstance(n, str) or not n for n in names)
            or len(set(names)) != len(names)
        ):
            raise ValueError("replica names must be non-empty, unique strings")
        if type(w) is not int or not 1 <= w <= len(names):
            raise ValueError("w must be an int between 1 and the number of replicas")
        self.replicas = {name: Replica(name) for name in names}
        self.w = w
        self._versions: dict[str, int] = {}

    def _replica(self, name: str) -> Replica:
        if name not in self.replicas:
            raise ValueError(f"unknown replica {name!r}")
        return self.replicas[name]

    def _write(self, key: str, value: str | None) -> tuple[int, int]:
        up = [rep for rep in self.replicas.values() if rep.up]
        if len(up) < self.w:
            raise QuorumError(f"{len(up)} of {self.w} replicas up")
        version = self._versions.get(key, 0) + 1
        self._versions[key] = version
        for rep in up:
            rep.data[key] = Record(version, value)
        return version, len(up)

    def write(self, key: str, value: str) -> tuple[int, int]:
        return self._write(key, value)

    def delete(self, key: str) -> tuple[int, int]:
        return self._write(key, None)

    def fail(self, name: str) -> None:
        self._replica(name).up = False

    def recover(self, name: str) -> None:
        self._replica(name).up = True

    def read(self, name: str, key: str) -> str | None:
        rep = self._replica(name)
        if not rep.up:
            raise QuorumError(f"{name} is down")
        record = rep.data.get(key)
        return None if record is None else record.value

    def force(self, name: str, key: str, record: Record) -> None:
        """Supplied for tests: place a record directly, as a partitioned writer might have."""
        self._replica(name).data[key] = record
        self._versions[key] = max(self._versions.get(key, 0), record.version)

    def anti_entropy(self) -> RecoveryReport:
        report = RecoveryReport()
        up = [rep for rep in self.replicas.values() if rep.up]
        for key in sorted({k for rep in up for k in rep.data}):
            copies = [rep.data[key] for rep in up if key in rep.data]
            newest = max(record.version for record in copies)
            winners = {record for record in copies if record.version == newest}
            if len(winners) > 1:
                report.conflicts.append(key)
                continue
            (winner,) = winners
            for rep in up:
                current = rep.data.get(key)
                if current == winner:
                    continue
                if current is None:
                    report.missing += 1
                else:
                    report.stale += 1
                rep.data[key] = winner
        return report

    def converged(self) -> bool:
        replicas = list(self.replicas.values())
        return all(rep.up for rep in replicas) and all(
            rep.data == replicas[0].data for rep in replicas
        )
