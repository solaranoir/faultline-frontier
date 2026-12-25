import { LessonSchema } from "../../schemas/lesson";

/** Issue 324: the anti-entropy section of Redundancy Is Not Resilience, expanded into its own lesson with tombstones. Issue 343 adds read repair. */
export const missingDispatchesLesson = LessonSchema.parse({
  id: "lesson-missing-dispatches",
  slug: "missing-dispatches",
  title: "The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair",
  summary:
    "Replica B was offline while observations changed, and nobody will write those records again. Find the divergence with bucket digests, repair missing and stale records with a stated version policy, report conflicts instead of guessing, keep deletions from coming back, and compare repairing on reads with repairing in the background.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-repair-the-dispatches",
  estimatedMinutes: 45,
  learningObjectives: [
    "Explain why replicas diverge and why new writes alone never repair records nobody writes again.",
    "Compare replicas with bucket digests over a deterministic, unambiguous serialization, and say what they cost locally and on the network.",
    "Repair missing and stale records under a stated version order, count repairs, and report same-version conflicts for a policy.",
    "Use tombstones so deletions spread like writes, and show how purging them too early resurrects data.",
    "Compare read repair with background anti-entropy under the same version policy, including read coverage, repair counts and what each leaves stale.",
    "Test detection, repair, idempotence, conflicts and convergence.",
  ],
  prerequisites: [
    "Copies Have Obligations: Quorum Reads and Writes",
    "The Late Dispatch: Replication Lag and Read Consistency",
    "The Fifth Outpost: Consistent Hashing and Data Placement",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Replica B was offline for an hour. While it was gone, observation_42 went from version 3 to version 5, observation_1001 was created, and obs-7 was deleted. B came back with yesterday's view of all three, and nothing will fix them: nobody is writing those records any more. Read repair, section 4, only fixes records someone reads. Most of this lesson is the background process that finds and repairs the rest.",
    },
    {
      type: "text",
      content:
        "1. Divergence, and finding it cheaply. Comparing every record across replicas means sending every record. Instead, each replica hashes its records into a fixed number of buckets and the replicas exchange one digest per bucket. Only buckets whose digests differ are compared record by record. This is a simplified, Merkle-inspired scheme: real stores such as Cassandra build a tree of hashes so they can narrow the search level by level; one level of buckets shows the idea. The digest is only as good as the bytes it hashes. f\"{key}={value}\" makes \"obs=1\" with \"kp 4.3\" and \"obs\" with \"1=kp 4.3\" the same string, and str(None) the same as the text \"None\". The repair code serializes [key, version, value] as JSON, which keeps them apart, and hashes keys in sorted order so the same records always give the same digest.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import json
from dataclasses import dataclass


def position(key: str) -> int:
    return int.from_bytes(hashlib.sha256(key.encode()).digest()[:8], "big")


@dataclass(frozen=True)
class Record:
    version: int
    value: str | None  # None is a tombstone: "deleted at this version"


Store = dict[str, Record]


def serialize(key: str, record: Record) -> bytes:
    # JSON is deterministic and unambiguous here:
    # "a=b" + "c" can't collide with "a" + "b=c".
    return json.dumps(
        [key, record.version, record.value], separators=(",", ":")
    ).encode()


def bucket_digests(store: Store, buckets: int = 16) -> list[str]:
    hashes = [hashlib.sha256() for _ in range(buckets)]
    for key in sorted(store):  # sorted: the same records, the same digest
        hashes[position(key) % buckets].update(serialize(key, store[key]))
    return [h.hexdigest() for h in hashes]


def suspect_keys(a: Store, b: Store, buckets: int = 16) -> list[str]:
    da, db = bucket_digests(a, buckets), bucket_digests(b, buckets)
    suspect = {i for i in range(buckets) if da[i] != db[i]}
    return sorted(
        k for k in a.keys() | b.keys() if position(k) % buckets in suspect
    )


class Conflict(Exception):
    pass


def repair(a: Store, b: Store, buckets: int = 16) -> int:
    copied = 0
    for key in suspect_keys(a, b, buckets):
        ra, rb = (
            a.get(key),
            b.get(key),
        )  # None here means "absent", not "deleted"
        if ra == rb:
            continue
        if ra is not None and rb is not None and ra.version == rb.version:
            raise Conflict(
                f"{key}: version {ra.version} holds two different records"
            )
        newest = max(
            (r for r in (ra, rb) if r is not None), key=lambda r: r.version
        )
        for store in (a, b):
            if store.get(key) != newest:
                store[key] = newest
                copied += 1
    return copied`,
      explanation:
        "Record pairs a version with a value, and value None is a tombstone. suspect_keys compares 16 digests and returns only the keys in mismatched buckets. repair copies the newest record by version, counts each copy, and refuses to pick between two different records under the same version.",
    },
    {
      type: "code",
      language: "python",
      code: `from repair import Record, bucket_digests, position, serialize, suspect_keys


def test_naive_serialization_collides():
    naive = lambda key, value: f"{key}={value}".encode()  # noqa: E731
    assert naive("obs=1", "kp 4.3") == naive(
        "obs", "1=kp 4.3"
    )  # two records, one byte string
    assert serialize("obs=1", Record(1, "kp 4.3")) != serialize(
        "obs", Record(1, "1=kp 4.3")
    )
    assert serialize("k", Record(1, None)) != serialize(
        "k", Record(1, "None")
    )


def test_digests_point_at_the_divergent_bucket():
    a = {f"observation_{i}": Record(1, "ok") for i in range(1_000)}
    b = dict(reversed(list(a.items())))  # same records, other order
    assert bucket_digests(a) == bucket_digests(b)

    a["observation_42"] = Record(5, "kp 4.3")  # B was offline
    suspects = suspect_keys(a, b)
    assert "observation_42" in suspects
    assert all(
        position(k) % 16 == position("observation_42") % 16
        for k in suspects
    )
    print(
        f"local work: hash {len(a) + len(b)} records; "
        f"sent: 16 digests, then {len(suspects)} keys"
    )
    assert len(suspects) < 100`,
      explanation:
        "The first test shows the naive encoding colliding. The second shows the cost split. Locally, each replica still hashes every record, 2,000 here, so digests save network transfer, not disk reads. On the wire, 16 digests are sent, then only the 56 keys in the one mismatched bucket.",
    },
    {
      type: "text",
      content:
        "2. Repair under a stated policy. The version order is an assumption, so write it down. Here each key's versions come from one writer and only grow, so a higher version is newer. Absent means missing, never \"version 0\". A missing record is copied, a stale one replaced, and each copy counts once. Two different records under the same version mean the assumption broke, for example two writers during a partition. Repair must not settle that by comparing values. It reports a conflict for a policy to resolve: last-writer-wins with a tie-breaker that is part of the version, a merge function, siblings kept for the application, or review. Repair is idempotent: running it again on repaired replicas copies nothing.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from repair import Conflict, Record, repair


def stores():
    a = {f"observation_{i}": Record(1, "ok") for i in range(1_000)}
    return a, dict(a)


def test_missing_and_stale_records_are_repaired_once():
    a, b = stores()
    a["observation_42"] = Record(5, "kp 4.3")  # stale on B
    a["observation_1001"] = Record(1, "new")  # missing on B
    assert repair(a, b) == 2
    assert a == b
    assert repair(a, b) == 0  # idempotent: a second pass changes nothing


def test_same_version_different_values_is_a_conflict():
    a, b = stores()
    a["observation_9"], b["observation_9"] = (
        Record(4, "kp 2.0"),
        Record(4, "kp 6.0"),
    )
    with pytest.raises(Conflict):
        repair(a, b)`,
      explanation:
        "Two copies repaired, then none on the second pass. The conflict test is the brief's warning made executable: the highest version can't win when there are two of them.",
    },
    {
      type: "text",
      content:
        "3. Deletes are writes. If a delete simply removes the record, repair sees B's surviving copy as missing on A and copies it back: the deleted observation is resurrected. A tombstone records the deletion as a new version, so it spreads like any write and beats the older value. Tombstones cost space, so stores purge them, but only after every replica has seen them, usually after a grace period longer than any outage you expect (Cassandra's gc_grace_seconds). Purge too early and a replica that was offline still holds the old value, with nothing left to say it was deleted.",
    },
    {
      type: "code",
      language: "python",
      code: `from repair import Record, repair


def test_deleting_by_removal_resurrects():
    a = {"obs-7": Record(1, "kp 3.0")}
    b = dict(a)
    del a["obs-7"]  # A "deletes" by forgetting
    repair(a, b)
    assert a["obs-7"] == Record(
        1, "kp 3.0"
    )  # B's copy looks missing on A: it comes back


def test_a_tombstone_spreads_like_a_write():
    a = {"obs-7": Record(1, "kp 3.0")}
    b = dict(a)
    a["obs-7"] = Record(2, None)  # deleted at version 2
    assert repair(a, b) == 1
    assert b["obs-7"] == Record(2, None)


def test_purging_tombstones_too_early_resurrects():
    a = {"obs-7": Record(2, None)}
    b = {
        "obs-7": Record(1, "kp 3.0")
    }  # B was offline when the delete happened
    del a["obs-7"]  # tombstone purged before B caught up
    repair(a, b)
    assert a["obs-7"] == Record(1, "kp 3.0")  # the deleted value is back`,
      explanation:
        "Three tests, three outcomes. Deleting by removal resurrects the record. A tombstone spreads. A tombstone purged before the offline replica caught up resurrects it as surely as no tombstone at all.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A repair can stop partway, when a process crashes or a time budget runs out. Each record copy here is whole, so a partial repair leaves replicas closer, never inconsistent per record. The next pass finds the remaining differences through the digests. That holds only while copies are atomic per record. Copying half a record's fields would need its own recovery.",
    },
    {
      type: "text",
      content:
        "4. Read repair, compared. Background anti-entropy sweeps every record whether or not anyone reads it. Read repair fixes stale copies on the read path: the coordinator reads the replicas that are up, returns the newest record and writes it back to any replica that disagrees. It must use the same policy as anti-entropy, or the two processes fight. Newest version wins, absent is not version 0, and a same-version disagreement is a conflict, not a tie settled by comparing values. Reading a key no replica holds returns nothing and writes nothing; the original version of this example wrote an empty record into every replica, inventing data. Read repair only reaches the replicas it consulted (its read coverage), so a replica that is down stays stale. Convergence is conditional: only the keys that were read, only among the replicas that answered. That is why systems run both: read repair keeps hot data fresh quickly, and anti-entropy guarantees everything else eventually converges.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass

from repair import Conflict, Record, Store, repair

__all__ = [
    "Conflict",
    "ReadResult",
    "Unavailable",
    "read_with_repair",
    "sweep",
]


class Unavailable(Exception):
    pass


@dataclass(frozen=True)
class ReadResult:
    value: str | None  # None: no record anywhere, or a tombstone
    found: bool  # did any consulted replica hold a record?
    consulted: int  # read coverage: how many replicas answered
    repaired: int  # copies written on the read path


def read_with_repair(
    replicas: list[Store | None], key: str, quorum: int
) -> ReadResult:
    """Read the replicas that are up (None is down); repair those read."""
    up = [store for store in replicas if store is not None]
    if len(up) < quorum:
        raise Unavailable(f"{len(up)} of {quorum} replicas answered")
    copies = [store[key] for store in up if key in store]
    if not copies:
        return ReadResult(
            None, False, len(up), 0
        )  # nothing to repair, nothing invented
    newest = max(record.version for record in copies)
    winners = {record for record in copies if record.version == newest}
    if len(winners) > 1:
        raise Conflict(
            f"{key}: version {newest} holds {len(winners)} records"
        )
    (winner,) = winners
    repaired = 0
    for store in up:
        if store.get(key) != winner:
            store[key] = winner
            repaired += 1
    return ReadResult(winner.value, True, len(up), repaired)


def sweep(replicas: list[Store]) -> int:
    """Repair every pair, read or not. Returns the copies written."""
    copied = 0
    for i in range(len(replicas)):
        for j in range(i + 1, len(replicas)):
            copied += repair(replicas[i], replicas[j])
    return copied`,
      explanation:
        "read_with_repair reuses Record and Conflict from repair.py and reports what it did: the value, whether any replica held a record, how many replicas answered and how many copies it wrote. sweep runs the pairwise repair from section 2 over every pair.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from read_repair import Conflict, Unavailable, read_with_repair, sweep
from repair import Record


def three_replicas():
    a = {"obs-1": Record(7, "kp 4.3"), "obs-2": Record(3, "kp 2.0")}
    b = dict(a)
    c = {
        "obs-1": Record(5, "kp 3.7"),
        "obs-2": Record(1, "kp 1.0"),
    }  # C missed both updates
    return [a, b, c]


def test_read_repairs_only_what_it_reads():
    a, b, c = three_replicas()
    result = read_with_repair([a, b, c], "obs-1", quorum=2)
    assert (result.value, result.consulted, result.repaired) == (
        "kp 4.3",
        3,
        1,
    )
    assert c["obs-1"] == Record(7, "kp 4.3")
    assert c["obs-2"] == Record(1, "kp 1.0")  # never read, still stale


def test_a_missing_key_is_not_invented():
    replicas = three_replicas()
    result = read_with_repair(replicas, "obs-9", quorum=2)
    assert (result.value, result.found, result.repaired) == (None, False, 0)
    assert all("obs-9" not in store for store in replicas)


def test_a_down_replica_is_not_repaired_by_reads():
    a, b, c = three_replicas()
    result = read_with_repair([a, b, None], "obs-1", quorum=2)  # C is down
    assert (result.consulted, result.repaired) == (2, 0)
    assert c["obs-1"] == Record(
        5, "kp 3.7"
    )  # converged only among the replicas asked
    with pytest.raises(Unavailable):
        read_with_repair([a, None, None], "obs-1", quorum=2)


def test_an_equal_version_disagreement_is_a_conflict():
    a = {"obs-9": Record(4, "kp 2.0")}
    b = {"obs-9": Record(4, "kp 6.0")}
    with pytest.raises(Conflict):
        read_with_repair([a, b], "obs-9", quorum=1)
    assert (
        a["obs-9"].value == "kp 2.0" and b["obs-9"].value == "kp 6.0"
    )  # nothing written


def test_a_tombstone_is_found_and_spread():
    a = {"obs-3": Record(6, None)}
    b = {"obs-3": Record(5, "kp 1.0")}
    result = read_with_repair([a, b], "obs-3", quorum=2)
    assert (result.value, result.found, result.repaired) == (None, True, 1)
    assert b["obs-3"] == Record(6, None)


def test_background_sweep_needs_no_reads():
    replicas = three_replicas()
    assert sweep(replicas) == 2  # obs-1 and obs-2 on C
    assert replicas[0] == replicas[1] == replicas[2]
    assert sweep(replicas) == 0`,
      explanation:
        "The comparison the original lesson made is kept: reading obs-1 repairs C's obs-1 and leaves obs-2 stale. The new tests pin down the policy: missing keys aren't invented, down replicas aren't reached, equal-version disagreements raise, tombstones spread, and the sweep reaches what reads never do.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Repair the Dispatches, a graded challenge in the Proving Grounds. Implement an unambiguous serializer, bucket digests, the list of mismatched buckets, and repair with a report: copies written, keys examined, and conflicts left for a policy. Tombstones must spread, missing must never mean deleted, and a later write must beat an older tombstone. Hidden tests compare 150 random divergences with a model and check that repair only examines suspect buckets.",
    },
    {
      type: "text",
      content:
        "5. Debrief. Anti-entropy is three decisions. How to find differences cheaply: digests over a canonical encoding. Which copy wins: a written-down version order, with conflicts reported when it fails. What a delete is: a tombstone, kept until everyone has it. And when to repair: on reads for hot data, in the background for everything. Test each one with the failure it prevents: the colliding encoding, the tie, the resurrection. The next lesson leaves the replicas and turns to the API in front of them, when some of its sources don't answer.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How does a replica that was offline catch up on records nobody writes any more? An anti-entropy process compares replicas in the background. Exchanging digests per range of keys (a Merkle tree in Cassandra or Dynamo-style stores) keeps the network cost proportional to the differences. Records in mismatched ranges are then compared and repaired by version. Follow-up: what about deletes? Record them as tombstones with a version, so they win over older values during repair. Purge them only after a grace period longer than any replica can be away, or deleted data comes back.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Repair needs a definition of newer, a plan for when there are two of them, and a record of every delete. Without those, a repair process only spreads the damage faster.",
    },
  ],
  simulationId: "sim-missing-dispatches",
  quizId: "quiz-missing-dispatches",
  tags: ["anti-entropy", "replica-repair", "tombstones", "conflicts", "distributed-systems"],
  published: true,
  version: 2,
});
