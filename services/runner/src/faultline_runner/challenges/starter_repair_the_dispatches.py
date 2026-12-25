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
    copied: int = 0                                     # records written, on either side
    compared: int = 0                                   # keys examined in mismatched buckets
    conflicts: list[str] = field(default_factory=list)  # keys left for a policy, sorted


def _check_buckets(buckets: int) -> None:
    if type(buckets) is not int or buckets < 1:
        raise ValueError("buckets must be an int of at least 1")


def serialize(key: str, record: Record) -> bytes:
    # TODO: a deterministic, unambiguous encoding of (key, version, value).
    raise NotImplementedError


def digests(store: Store, buckets: int = 16) -> list[str]:
    # TODO: one SHA-256 hex digest per bucket (bucket = point(key) % buckets), over the
    # bucket's records in sorted key order. ValueError if buckets isn't an int >= 1.
    raise NotImplementedError


def mismatched(a: Store, b: Store, buckets: int = 16) -> list[int]:
    # TODO: the indices of buckets whose digests differ, in order.
    raise NotImplementedError


def repair(a: Store, b: Store, buckets: int = 16) -> RepairReport:
    # TODO: examine only keys in mismatched buckets. Copy a missing record, or the higher
    # version, to the other side; report same-version disagreements as conflicts and
    # leave both copies alone. Tombstones are records: they spread like writes.
    raise NotImplementedError
