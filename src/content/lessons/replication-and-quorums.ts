import { LessonSchema } from "../../schemas/lesson";

/** Copies Have Obligations (issue 334 keeps this lesson's IDs): quorum reads and writes, acknowledgments, version conflicts and what quorum overlap does not guarantee. */
export const replicationAndQuorumsLesson = LessonSchema.parse({
  id: "lesson-replication-and-quorums-01",
  slug: "replication-and-quorums",
  title: "Copies Have Obligations: Quorum Reads and Writes",
  summary:
    "With N replicas, writes that wait for W acknowledgments and reads that ask R replicas meet whenever R + W > N. Prove it by enumeration, then see what overlap doesn't buy: failed writes that appear later, version ties decided by payloads, and a newer read followed by an older one.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-establish-the-quorum",
  estimatedMinutes: 35,
  learningObjectives: [
    "Explain why R + W > N makes every read quorum meet every write quorum, and which assumptions that rests on.",
    "Predict read and write availability for given N, W and R, and what a failed write leaves behind.",
    "Choose the newest copy by version, and treat equal versions with different values as a conflict.",
    "Show a new-old inversion between two reads despite overlapping quorums, and how read repair closes it.",
  ],
  prerequisites: [
    "Word Travels Slow: Read-After-Write Consistency",
    "Two Clerks, One Ledger: Optimistic Concurrency Control",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Radio Atlas keeps every solar observation on five replicas, so losing a machine loses no data. Copies also make it possible for two clients to get different answers to the same question. This lesson is the arithmetic of quorums, and the limits of that arithmetic: what overlapping reads and writes guarantee, and what they leave to the protocol around them.",
    },
    {
      type: "text",
      content:
        "1. Quorum reads and writes. With N replicas, a write waits for W acknowledgments and a read collects R responses. If R + W > N, every read group shares at least one replica with every write group: by counting, a read group and a write group together name R + W > N replicas, so at least one appears in both. With N = 5, W = 3, R = 3: a write reaches three replicas, a later read contacts three, and at least one of them has the write. The tests check the claim by brute force: the ten possible read quorums of five, and every (N, R, W) up to seven replicas.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field


class QuorumError(Exception):
    """Fewer replicas answered than the quorum requires."""


class ConflictError(Exception):
    """Two replicas hold different values under the same version."""


@dataclass(frozen=True)
class Stamped:
    version: int
    value: str


@dataclass
class Replica:
    name: str
    up: bool = True
    data: dict[str, Stamped] = field(default_factory=dict)


def quorum_write(replicas: list[Replica], key: str, value: str, version: int, w: int) -> int:
    if not 1 <= w <= len(replicas):
        raise ValueError(f"w must be between 1 and {len(replicas)}")
    acks = 0
    for replica in replicas:
        if replica.up:
            replica.data[key] = Stamped(version, value)   # applied, even if the write fails overall
            acks += 1
    if acks < w:
        raise QuorumError(f"only {acks} of {w} required acknowledgments")
    return acks


def quorum_read(group: list[Replica], key: str, r: int) -> Stamped | None:
    answering = [replica for replica in group if replica.up][:r]
    if len(answering) < r:
        raise QuorumError(f"only {len(answering)} of {r} replicas answered")
    found = [replica.data[key] for replica in answering if key in replica.data]
    if not found:
        return None
    newest = max(stamped.version for stamped in found)      # compare versions, never payloads
    values = {stamped.value for stamped in found if stamped.version == newest}
    if len(values) > 1:
        raise ConflictError(f"version {newest} holds {sorted(values)}")
    return Stamped(newest, values.pop())


def five_replicas(down: int = 0) -> list[Replica]:
    replicas = [Replica(f"r{i}") for i in range(5)]
    for replica in replicas[5 - down:]:
        replica.up = False
    return replicas`,
      explanation:
        "Stamped pairs a value with its version. quorum_write applies the write to every replica that is up, and still applies it when it then raises. quorum_read compares versions, never values.",
    },
    {
      type: "code",
      language: "python",
      code: `from itertools import combinations

import pytest
from quorum import QuorumError, five_replicas, quorum_read, quorum_write


def test_write_succeeds_with_two_replicas_down():
    assert quorum_write(five_replicas(down=2), "kp", "4.3", version=1, w=3) == 3


def test_write_fails_with_three_replicas_down():
    replicas = five_replicas(down=3)
    with pytest.raises(QuorumError):
        quorum_write(replicas, "kp", "4.3", version=1, w=3)
    assert replicas[0].data["kp"].value == "4.3"       # a failed write can still be partly applied


def test_every_read_quorum_overlaps_the_write_quorum():
    replicas = five_replicas(down=2)
    quorum_write(replicas, "kp", "4.3", version=1, w=3)
    for replica in replicas:
        replica.up = True                              # the two stale replicas come back
    groups = list(combinations(replicas, 3))
    assert len(groups) == 10                           # all 10 possible read quorums
    for group in groups:
        assert quorum_read(list(group), "kp", r=3).value == "4.3"


def test_r_plus_w_greater_than_n_is_exactly_what_guarantees_overlap():
    for n in range(1, 8):
        nodes = range(n)
        for r in range(1, n + 1):
            for w in range(1, n + 1):
                always = all(set(read) & set(write)
                             for read in combinations(nodes, r)
                             for write in combinations(nodes, w))
                assert always == (r + w > n), (n, r, w)`,
      explanation:
        "The last test is the theorem itself: for every N up to 7, every R-subset meets every W-subset exactly when R + W > N. Overlap is arithmetic, which is why it's cheap to verify and easy to over-trust.",
    },
    {
      type: "text",
      content:
        "2. The assumptions under the arithmetic. The counting argument holds only if the replica set is fixed (no membership change mid-operation), an acknowledging replica keeps the write (a crash that loses it shrinks the write group), both quorums are drawn from the same N, and versions are comparable. Sloppy quorums, which accept writes on fallback nodes during failures, break the first assumption on purpose. Availability follows from the sizes: a write needs W replicas up and a read needs R, so N = 5, W = 3, R = 3 tolerates two failures for both, while W = 5, R = 1 makes reads cheap and lets a single failure stop writes.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from quorum import QuorumError, five_replicas, quorum_read, quorum_write


def test_a_failed_write_can_appear_in_a_later_read():
    replicas = five_replicas(down=3)
    with pytest.raises(QuorumError):
        quorum_write(replicas, "kp", "kp 5.0", version=2, w=3)   # the client is told: failed
    for replica in replicas:
        replica.up = True
    group = [replicas[0], replicas[2], replicas[3]]
    assert quorum_read(group, "kp", r=3).value == "kp 5.0"      # ...and a reader sees it anyway


def test_reads_and_writes_have_their_own_availability():
    replicas = five_replicas(down=3)
    with pytest.raises(QuorumError):
        quorum_read(replicas, "kp", r=3)            # 2 up, 3 needed: no read
    assert quorum_read(replicas, "kp", r=2) is None  # R = 2 still answers (but R + W = 5 = N)`,
      explanation:
        "An acknowledgment shortfall doesn't undo anything: the replicas that applied the write keep it. The client was told the write failed, and a later read returns it anyway, because it is the newest version a read quorum found.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A failed quorum write is not a rolled-back write. It may be invisible now and visible later, so a client that retries must use the same version or an idempotency key, and readers must tolerate seeing it.",
    },
    {
      type: "text",
      content:
        "3. Versions decide, payloads never do. The original lesson stored (version, value) tuples and took max(). On a version tie, max() compares the values, so the string order of the payloads silently picks a winner. Ties happen whenever two writers choose the same version, which nothing in a plain quorum write prevents. Compare versions only, and treat equal versions with different values as a conflict to resolve on purpose: by a deterministic tie-breaker that is part of the version (such as a writer ID), by keeping both (siblings), or by refusing the read.",
    },
    {
      type: "code",
      language: "python",
      code: `from itertools import combinations

import pytest
from quorum import ConflictError, Replica, Stamped, quorum_read, quorum_write


def test_tuple_max_lets_the_payload_break_a_version_tie():
    answers = [(3, "kp 4.3"), (3, "kp 10.0")]       # two writers both used version 3
    assert max(answers) == (3, "kp 4.3")            # "4" > "1": string order picked the winner


def test_versions_decide_and_ties_with_different_values_are_conflicts():
    a, b = Replica("a"), Replica("b")
    a.data["kp"] = Stamped(3, "kp 4.3")
    b.data["kp"] = Stamped(3, "kp 10.0")
    with pytest.raises(ConflictError):
        quorum_read([a, b], "kp", r=2)
    b.data["kp"] = Stamped(2, "kp 9.9")             # higher payload, lower version
    assert quorum_read([a, b], "kp", r=2) == Stamped(3, "kp 4.3")


def test_two_small_write_quorums_can_both_succeed_without_meeting():
    replicas = [Replica(f"r{i}") for i in range(5)]
    left, right = replicas[:2], replicas[3:]
    quorum_write(left, "kp", "kp 4.3", version=3, w=2)    # writer A reaches r0, r1
    quorum_write(right, "kp", "kp 10.0", version=3, w=2)  # writer B reaches r3, r4
    with pytest.raises(ConflictError):
        quorum_read([replicas[0], replicas[2], replicas[4]], "kp", r=3)


def test_w_greater_than_half_makes_every_two_write_quorums_meet():
    nodes = range(5)
    assert all(set(x) & set(y) for x in combinations(nodes, 3) for y in combinations(nodes, 3))
    assert not all(set(x) & set(y) for x in combinations(nodes, 2) for y in combinations(nodes, 2))`,
      explanation:
        "Two writers with W = 2 of 5 reach disjoint replicas and both succeed with version 3. A read that touches both finds the conflict. With W = 3, any two write quorums share a replica (W > N/2), so a replica that refuses a version it already holds can stop the second writer: that's write-write intersection, and it needs that extra rule on the replica to mean anything.",
    },
    {
      type: "text",
      content:
        "4. Overlap is not linearizability. A write that is still in flight has reached some replicas and not others. Reader A's quorum includes an updated replica and returns the new value. Reader B starts after A has finished, picks a quorum without it, and returns the old value. Each read overlapped the write's eventual quorum, yet the history runs newer, then older: no single order of operations explains it. Read repair, where a reader writes the newest version back to a quorum before answering (the second phase of the ABD algorithm), closes this inversion for a single writer. With several writers, each write must first read a quorum to choose a version above any it finds (multi-writer ABD). Anything beyond a plain register, such as compare-and-set or a change of membership, needs consensus.",
    },
    {
      type: "code",
      language: "python",
      code: `from quorum import Replica, Stamped, five_replicas, quorum_read


def apply(replica: Replica, key: str, stamped: Stamped) -> None:
    replica.data[key] = stamped


def read_with_repair(group: list[Replica], key: str, r: int) -> Stamped | None:
    newest = quorum_read(group, key, r)
    if newest is not None:
        for replica in group:                      # write back before answering
            if replica.data.get(key, Stamped(0, "")).version < newest.version:
                apply(replica, key, newest)
    return newest


def test_overlapping_quorums_still_allow_a_new_old_inversion():
    r = five_replicas()
    for replica in r:
        apply(replica, "kp", Stamped(1, "kp 4.3"))
    apply(r[0], "kp", Stamped(2, "kp 5.0"))         # the write has reached one replica so far

    first = quorum_read([r[0], r[1], r[2]], "kp", r=3)    # reader A finishes...
    second = quorum_read([r[2], r[3], r[4]], "kp", r=3)   # ...then reader B starts
    assert first.value == "kp 5.0"
    assert second.value == "kp 4.3"                 # newer, then older: not linearizable


def test_read_repair_closes_this_inversion():
    r = five_replicas()
    for replica in r:
        apply(replica, "kp", Stamped(1, "kp 4.3"))
    apply(r[0], "kp", Stamped(2, "kp 5.0"))

    first = read_with_repair([r[0], r[1], r[2]], "kp", r=3)   # A writes 5.0 back to r1, r2
    second = quorum_read([r[2], r[3], r[4]], "kp", r=3)       # B's quorum includes r2
    assert (first.value, second.value) == ("kp 5.0", "kp 5.0")`,
      explanation:
        "The same five replicas, the same in-flight write. Without repair, A then B reads 5.0 then 4.3. With repair, A writes 5.0 back to r1 and r2 before answering, so B's quorum, which includes r2, sees it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Choosing the highest version alone does not make a store linearizable. It picks the newest copy a read quorum happened to see. Stage 3 of the replicated store records histories like this one and checks them.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Establish the Quorum, stage 1 of the replicated store, a graded challenge in the Proving Grounds. Build QuorumStore over independent replicas: validate W and R, count acknowledgments, keep partial writes where they landed and never reuse their versions, and choose the newest copy by version with conflicts reported. Hidden tests run two hundred random clusters against a model. The simulator is a teaching model, not a database: one coordinator assigns versions and nothing is durable.",
    },
    {
      type: "text",
      content:
        "5. Debrief. R + W > N is a counting fact about sets, and it is only as good as its assumptions. Within them, it says a read will find some copy of the latest acknowledged write; it doesn't say a failed write vanished, that versions are unique, or that two reads agree on order. Pick versions deliberately, compare nothing else, and treat the protocol around the quorum (read repair, conflict handling, consensus where it's needed) as the part that makes promises to clients. The next lesson follows a single copy as it falls behind.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: With N = 5, W = 3 and R = 3, is every read guaranteed to return the latest write? Every read quorum meets every write quorum, so a read contacts at least one replica that acknowledged the latest completed write, and returns it if versions are compared correctly. That's not a guarantee of linearizability: a write still in flight can be seen by one read and missed by a later one, a failed write can surface, and two writers can pick the same version. Follow-up: what does it take to close those gaps? Unique versions (counter plus writer ID), read repair before answering, a version-discovery phase before each write when there are several writers, and consensus for anything beyond a plain register, such as compare-and-set or membership changes.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Quorum overlap is arithmetic; consistency is a protocol. Verify the arithmetic exhaustively, and test the protocol with histories.",
    },
  ],
  simulationId: "sim-replication-and-quorums-01",
  quizId: "quiz-replication-and-quorums-01",
  tags: ["replication", "quorums", "versioning", "partial-failure", "distributed-systems"],
  published: true,
  version: 2,
});
