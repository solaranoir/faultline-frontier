"""Repair the Dispatches: bucket digests, tombstones and repair (issue 324).

Assumptions: each key's versions come from one writer and only grow; a record
with value None is a tombstone (a deletion that must spread like a write). The
digest scheme is Merkle-inspired, one level deep: a hash per bucket, not a tree.
"""

import hashlib
import json
from dataclasses import dataclass, field


def point(key: str) -> int:
    """Supplied: a stable 64-bit position."""
    return int.from_bytes(hashlib.sha256(key.encode()).digest()[:8], "big")


@dataclass(frozen=True)
class Record:
    version: int
    value: str | None  # None marks a tombstone

    @property
    def deleted(self) -> bool:
        return self.value is None


Store = dict[str, Record]


@dataclass
class RepairReport:
    copied: int = 0  # records written, on either side
    compared: int = 0  # keys examined in mismatched buckets
    conflicts: list[str] = field(default_factory=list)  # keys left for a policy, sorted


def _check_buckets(buckets: int) -> None:
    if type(buckets) is not int or buckets < 1:
        raise ValueError("buckets must be an int of at least 1")


def serialize(key: str, record: Record) -> bytes:
    """One unambiguous, deterministic encoding: JSON keeps "a=b" and None apart from text."""
    return json.dumps(
        [key, record.version, record.value], separators=(",", ":"), ensure_ascii=False
    ).encode()


def digests(store: Store, buckets: int = 16) -> list[str]:
    _check_buckets(buckets)
    hashes = [hashlib.sha256() for _ in range(buckets)]
    for key in sorted(store):
        hashes[point(key) % buckets].update(serialize(key, store[key]))
    return [h.hexdigest() for h in hashes]


def mismatched(a: Store, b: Store, buckets: int = 16) -> list[int]:
    return [
        i
        for i, (x, y) in enumerate(zip(digests(a, buckets), digests(b, buckets), strict=True))
        if x != y
    ]


def repair(a: Store, b: Store, buckets: int = 16) -> RepairReport:
    report = RepairReport()
    suspect = set(mismatched(a, b, buckets))
    for key in sorted(k for k in a.keys() | b.keys() if point(k) % buckets in suspect):
        report.compared += 1
        ra, rb = a.get(key), b.get(key)
        if ra == rb:
            continue
        if rb is None or (ra is not None and ra.version > rb.version):
            b[key] = ra
        elif ra is None or rb.version > ra.version:
            a[key] = rb
        else:
            report.conflicts.append(key)  # same version, different contents: not ours to pick
            continue
        report.copied += 1
    return report
