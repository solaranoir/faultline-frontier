import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair (issue 324). */
export const repairTheDispatchesChallenge = CodingChallengeSchema.parse({
  "id": "challenge-repair-the-dispatches",
  "title": "Repair the Dispatches: Digests, Tombstones and Repair",
  "description": "Find divergent replicas with bucket digests over an unambiguous encoding, repair missing and stale records, spread deletions as tombstones and report conflicts instead of guessing.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Repair the Dispatches: bucket digests, tombstones and repair (issue 324).\n\nAssumptions: each key's versions come from one writer and only grow; a record\nwith value None is a tombstone (a deletion that must spread like a write). The\ndigest scheme is Merkle-inspired, one level deep: a hash per bucket, not a tree.\n\"\"\"\n\nimport hashlib\nimport json\nfrom dataclasses import dataclass, field\n\n\ndef point(key: str) -> int:\n    \"\"\"Supplied: a stable 64-bit position.\"\"\"\n    return int.from_bytes(hashlib.sha256(key.encode()).digest()[:8], \"big\")\n\n\n@dataclass(frozen=True)\nclass Record:\n    version: int\n    value: str | None  # None marks a tombstone\n\n    @property\n    def deleted(self) -> bool:\n        return self.value is None\n\n\nStore = dict[str, Record]\n\n\n@dataclass\nclass RepairReport:\n    copied: int = 0                                     # records written, on either side\n    compared: int = 0                                   # keys examined in mismatched buckets\n    conflicts: list[str] = field(default_factory=list)  # keys left for a policy, sorted\n\n\ndef _check_buckets(buckets: int) -> None:\n    if type(buckets) is not int or buckets < 1:\n        raise ValueError(\"buckets must be an int of at least 1\")\n\n\ndef serialize(key: str, record: Record) -> bytes:\n    # TODO: a deterministic, unambiguous encoding of (key, version, value).\n    raise NotImplementedError\n\n\ndef digests(store: Store, buckets: int = 16) -> list[str]:\n    # TODO: one SHA-256 hex digest per bucket (bucket = point(key) % buckets), over the\n    # bucket's records in sorted key order. ValueError if buckets isn't an int >= 1.\n    raise NotImplementedError\n\n\ndef mismatched(a: Store, b: Store, buckets: int = 16) -> list[int]:\n    # TODO: the indices of buckets whose digests differ, in order.\n    raise NotImplementedError\n\n\ndef repair(a: Store, b: Store, buckets: int = 16) -> RepairReport:\n    # TODO: examine only keys in mismatched buckets. Copy a missing record, or the higher\n    # version, to the other side; report same-version disagreements as conflicts and\n    # leave both copies alone. Tombstones are records: they spread like writes.\n    raise NotImplementedError\n",
  "instructions": "Implement serialize(key, record), digests(store, buckets=16), mismatched(a, b, buckets=16) and repair(a, b, buckets=16). serialize returns deterministic bytes that never confuse two different (key, version, value) triples, including a tombstone (value None) with any text. digests returns one SHA-256 hex digest per bucket, where a key's bucket is point(key) % buckets, over the bucket's records in sorted key order; raise ValueError unless buckets is an int of at least 1 (bool included). mismatched lists the indices of buckets whose digests differ, in order. repair examines only keys in mismatched buckets, in sorted order, and returns a RepairReport. For each examined key (count it in compared): equal records need nothing; if one side lacks the record, copy it there; otherwise copy the higher version to the other side; under equal versions with different records, add the key to conflicts and leave both alone. Count each record written in copied. Absent never means deleted, and a tombstone is a record like any other.",
  "expectedFunction": "repair",
  "hints": [
    "json.dumps([key, version, value]) is unambiguous and turns None into null.",
    "Check for an absent side before comparing versions: an absent record isn't version 0.",
    "A conflict isn't a reason to stop: carry on with the other keys."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "serialization",
      "name": "Unambiguous encoding",
      "description": "Different records never serialize to the same bytes.",
      "visibility": "public",
      "testId": "rd_serialization",
      "points": 10
    },
    {
      "id": "digests",
      "name": "Digests",
      "description": "Order-independent digests point at exactly the changed buckets.",
      "visibility": "public",
      "testId": "rd_digests",
      "points": 10
    },
    {
      "id": "repair",
      "name": "Missing and stale",
      "description": "Missing and stale records are copied in both directions and counted.",
      "visibility": "public",
      "testId": "rd_missing_and_stale",
      "points": 15
    },
    {
      "id": "tombstones",
      "name": "Tombstones",
      "description": "Deletions spread, missing isn't deleted, and a later write beats an older tombstone.",
      "visibility": "public",
      "testId": "rd_tombstones",
      "points": 15
    },
    {
      "id": "conflicts",
      "name": "Conflicts",
      "description": "Same-version disagreements are reported, never settled, and repair carries on.",
      "visibility": "hidden",
      "testId": "rd_conflicts",
      "points": 15
    },
    {
      "id": "idempotent",
      "name": "Idempotence",
      "description": "A second repair copies nothing.",
      "visibility": "hidden",
      "testId": "rd_idempotent",
      "points": 10
    },
    {
      "id": "cost",
      "name": "Only suspect buckets",
      "description": "Repair examines only the keys in mismatched buckets.",
      "visibility": "hidden",
      "testId": "rd_scans_only_suspect_buckets",
      "points": 10
    },
    {
      "id": "randomized",
      "name": "A hundred and fifty divergences",
      "description": "Random divergence, deletes and conflicts checked against a model.",
      "visibility": "hidden",
      "testId": "rd_randomized",
      "points": 15
    }
  ],
  "tags": [
    "anti-entropy",
    "replica-repair",
    "tombstones",
    "conflicts",
    "distributed-systems"
  ]
});
