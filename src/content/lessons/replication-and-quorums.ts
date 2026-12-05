import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 8 (October 23, 2026). Issue #16. */
export const replicationAndQuorumsLesson = LessonSchema.parse({
  id: "lesson-replication-and-quorums-01",
  slug: "replication-and-quorums",
  title: "Copies Have Obligations: Quorums, Replication Lag, and Linearizability",
  summary:
    "October 23 engineering lab: quorum reads and writes, replication lag, checking histories for linearizability, asyncio.Condition, weakref, and parametrized contract fixtures.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 60,
  learningObjectives: [
    "Explain why R + W > N makes read and write quorums overlap, and what overlap does not guarantee",
    "Reproduce replication lag with a controlled delay and decide how stale reads are handled",
    "Check a recorded concurrent history for linearizability using real-time order",
    "Coordinate tasks on shared state with asyncio.Condition and wait_for predicates",
    "Build registries that do not keep objects alive with weakref",
    "Run one contract suite against every implementation with parametrized fixtures",
  ],
  prerequisites: [
    "Out of Time: Deadlines, Consistency, and Concurrency Limits",
    "Correct at the Boundary: Lost Updates, Traces, and Contracts",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Copies make a system survive the loss of a machine. They also make it possible for two clients to see different answers to the same question. Today's lab is about choosing what clients are allowed to observe, and testing that the system keeps that promise.",
    },

    // 1. Quorums
    {
      type: "text",
      content:
        "1. Quorum reads and writes. With N replicas, a write waits for W acknowledgments and a read collects R responses. If R + W > N, every read group shares at least one replica with every write group. With N = 5, W = 3, R = 3: a write reaches three replicas, a later read contacts three, and at least one of them has the write.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field
from itertools import combinations
import pytest

class QuorumError(Exception):
    pass

@dataclass
class Replica:
    up: bool = True
    data: dict = field(default_factory=dict)      # key -> (version, value)

def quorum_write(replicas: list[Replica], key, value, version: int, w: int) -> int:
    acks = 0
    for replica in replicas:
        if replica.up:
            replica.data[key] = (version, value)
            acks += 1
    if acks < w:
        raise QuorumError(f"only {acks} of {w} required acknowledgments")
    return acks

def read_from(group, key):
    return max(replica.data.get(key, (0, None)) for replica in group)[1]

def five_replicas(down: int) -> list[Replica]:
    replicas = [Replica() for _ in range(5)]
    for replica in replicas[5 - down:]:
        replica.up = False
    return replicas

def test_write_succeeds_with_two_replicas_down():
    assert quorum_write(five_replicas(down=2), "kp", 4.3, version=1, w=3) == 3

def test_write_fails_with_three_replicas_down():
    replicas = five_replicas(down=3)
    with pytest.raises(QuorumError):
        quorum_write(replicas, "kp", 4.3, version=1, w=3)
    assert replicas[0].data["kp"] == (1, 4.3)     # a failed write can still be partly applied

def test_every_read_quorum_overlaps_the_write_quorum():
    replicas = five_replicas(down=2)
    quorum_write(replicas, "kp", 4.3, version=1, w=3)
    for replica in replicas:
        replica.up = True                          # the two stale replicas come back
    for group in combinations(replicas, 3):        # all 10 possible read quorums
        assert read_from(group, "kp") == 4.3`,
      explanation:
        "The third test checks the overlap claim exhaustively: every one of the 10 possible read groups includes at least one replica with version 1. The second test shows an uncomfortable truth: a write reported as failed may still be stored on some replicas, and a later read may return it.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Quorum overlap alone does not make a system linearizable. Two concurrent writers can pick the same version, a read can see a write that later \"fails\", and two reads can disagree while a write is in flight. Real systems add version ordering, read repair, or a consensus protocol on top. W and R also trade latency and availability: larger quorums tolerate fewer failures.",
    },

    // 2. Replication lag
    {
      type: "text",
      content:
        "2. Replication lag. Replication lag is the delay between a commit on the primary and the change appearing on a replica. The Radio Atlas API writes a solar observation to the primary at 12:00:00.000; an analytics query hits a replica at 12:00:00.050; the replica receives the update at 12:00:00.080. For 80 milliseconds the replica answers with old data.",
    },
    {
      type: "code",
      language: "python",
      code: `class LaggingReplica:
    def __init__(self, lag_seconds: float):
        self.lag = lag_seconds
        self.pending: list[tuple[float, str, object]] = []
        self.data: dict[str, object] = {}

    def replicate(self, key: str, value, committed_at: float) -> None:
        self.pending.append((committed_at + self.lag, key, value))

    def read(self, key: str, now: float):
        arrived = [p for p in self.pending if p[0] <= now]
        for _, k, v in arrived:
            self.data[k] = v
        self.pending = [p for p in self.pending if p[0] > now]
        return self.data.get(key)

def test_replica_serves_stale_data_until_the_update_arrives():
    primary = {}
    replica = LaggingReplica(lag_seconds=0.080)

    primary["obs-17"] = "kp 4.3"                     # 12:00:00.000 primary commits
    replica.replicate("obs-17", "kp 4.3", committed_at=0.000)

    assert replica.read("obs-17", now=0.050) is None       # analytics query: stale
    assert replica.read("obs-17", now=0.080) == "kp 4.3"   # replica caught up`,
      explanation:
        "A controlled delay and an explicit clock make the stale window reproducible. The application's test then asserts whatever its documented consistency requirement is: stale is fine for an analytics dashboard, not for the user who just submitted the observation.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "For read-after-write paths, route the writer's reads to the primary for a short window, or wait until the replica has applied the writer's commit position (see Out of Time: Deadlines, Consistency, and Concurrency Limits). A successful write does not mean every replica can serve it yet.",
    },

    // 3. Linearizability
    {
      type: "text",
      content:
        "3. Linearizability testing. A system is linearizable if every operation appears to take effect atomically at some instant between its start and its completion. A register holds 10. Client A writes 20 and the write completes. Client B then starts a read and gets 10. Because B's read began after A's write finished, no legal ordering exists: the history is not linearizable. If B's read had overlapped the write, either 10 or 20 would be acceptable.",
    },
    {
      type: "code",
      language: "python",
      code: `from itertools import permutations
from typing import NamedTuple

class Op(NamedTuple):
    client: str
    kind: str          # "write" or "read"
    value: int         # value written, or value the read returned
    start: float
    end: float

def is_linearizable(history: list[Op], initial: int) -> bool:
    """Brute force: is there a legal register order that respects real time?"""
    for order in permutations(history):
        # If a finished before b started, a must come first.
        if any(later.end < earlier.start
               for i, earlier in enumerate(order) for later in order[i + 1:]):
            continue
        current, legal = initial, True
        for op in order:
            if op.kind == "write":
                current = op.value
            elif op.value != current:
                legal = False
                break
        if legal:
            return True
    return False

def test_stale_read_after_completed_write_is_not_linearizable():
    history = [Op("A", "write", 20, start=0.0, end=1.0),
               Op("B", "read", 10, start=2.0, end=3.0)]   # began after the write ended
    assert not is_linearizable(history, initial=10)

def test_overlapping_read_may_return_either_value():
    for seen in (10, 20):
        history = [Op("A", "write", 20, start=0.0, end=2.0),
                   Op("B", "read", seen, start=1.0, end=3.0)]   # overlaps the write
        assert is_linearizable(history, initial=10)`,
      explanation:
        "Record each operation's start, end, input, and output, then search for a sequential order that respects real time and register semantics. Brute force is exponential, so it only works for tiny histories; Jepsen's checkers (Knossos, Elle) do this at scale while injecting partitions, crashes, and clock faults.",
    },

    // 4. asyncio.Condition
    {
      type: "text",
      content:
        "4. asyncio.Condition. An Event says \"something happened\". A Condition combines a lock around shared state with notification, so tasks can wait until the state satisfies a predicate. wait_for(predicate) re-checks the predicate every time it is woken.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

class ReplicaSet:
    def __init__(self) -> None:
        self.condition = asyncio.Condition()
        self.healthy = 0

    async def mark_healthy(self) -> None:
        async with self.condition:
            self.healthy += 1
            self.condition.notify_all()

    async def wait_for_quorum(self, needed: int) -> int:
        async with self.condition:
            await self.condition.wait_for(lambda: self.healthy >= needed)
            return self.healthy

def test_waiters_proceed_only_when_the_predicate_holds():
    async def scenario():
        replicas = ReplicaSet()
        waiters = [asyncio.create_task(replicas.wait_for_quorum(2)) for _ in range(3)]

        await replicas.mark_healthy()                  # notified, but 1 < 2
        for _ in range(5):
            await asyncio.sleep(0)
        assert not any(waiter.done() for waiter in waiters)

        await replicas.mark_healthy()                  # now 2 >= 2
        return await asyncio.gather(*waiters)

    assert asyncio.run(scenario()) == [2, 2, 2]        # every eligible waiter proceeds`,
      explanation:
        "The first notification wakes every waiter, but the predicate is still false, so they go back to waiting. Always check the predicate: a notification means \"state changed\", not \"the state you want is true\".",
    },

    // 5. weakref
    {
      type: "text",
      content:
        "5. weakref. A weak reference points to an object without keeping it alive. A WeakValueDictionary drops an entry when its value is garbage-collected, which suits registries of temporary connection wrappers or cached objects that should not outlive their owners.",
    },
    {
      type: "code",
      language: "python",
      code: `import gc
import weakref

class Connection:
    pass

def test_registry_does_not_keep_connections_alive():
    registry = weakref.WeakValueDictionary()
    connection = Connection()
    registry["primary"] = connection
    probe = weakref.ref(connection)
    assert registry["primary"] is connection

    del connection        # drop the last strong reference
    gc.collect()          # CPython frees it immediately; other runtimes may need this

    assert probe() is None
    assert "primary" not in registry`,
      explanation:
        "weakref.ref() plus an explicit gc.collect() makes the test portable across Python implementations and catches objects kept alive by reference cycles. Do not use weak references for resources that must stay open until explicitly closed; something else must own them.",
    },

    // 6. Parametrized fixtures
    {
      type: "text",
      content:
        "6. Parametrized fixtures. A fixture with params runs every test that uses it once per parameter. Write one contract suite for an interface and run it against every implementation: the in-memory fake your unit tests use, and the real database adapter.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import pytest

class MemoryRepository:
    def __init__(self):
        self._rows: dict[str, str] = {}

    def put(self, key: str, value: str) -> None:
        self._rows[key] = value

    def get(self, key: str) -> str | None:
        return self._rows.get(key)

class SqliteRepository:
    def __init__(self):
        self._db = sqlite3.connect(":memory:")
        self._db.execute("CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT)")

    def put(self, key: str, value: str) -> None:
        with self._db:
            self._db.execute("INSERT OR REPLACE INTO kv VALUES (?, ?)", (key, value))

    def get(self, key: str) -> str | None:
        row = self._db.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
        return row[0] if row else None

@pytest.fixture(params=[MemoryRepository, SqliteRepository], ids=["memory", "sqlite"])
def repository(request):
    return request.param()

def test_get_returns_what_put_stored(repository):
    repository.put("obs-17", "kp 4.3")
    assert repository.get("obs-17") == "kp 4.3"

def test_missing_key_is_none(repository):
    assert repository.get("nope") is None

def test_put_overwrites(repository):
    repository.put("obs-17", "kp 4.3")
    repository.put("obs-17", "kp 5.0")
    assert repository.get("obs-17") == "kp 5.0"`,
      explanation:
        "Three tests become six, labelled [memory] and [sqlite]. If the fake ever behaves differently from the real adapter (raising on a missing key, say, or ignoring overwrites), the contract suite catches it before your unit tests start lying to you.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a replicated key-value store simulator with three replicas. (1) Store key-value pairs independently on each replica. (2) Propagate writes with configurable delays. (3) Require two acknowledgments for a quorum write. (4) Read from two replicas for a quorum read. (5) Simulate one unavailable replica. (6) Record each operation's start and completion time. Tests: all replicas healthy, the write succeeds; one replica unavailable, the write still succeeds; two unavailable, the write fails; delayed replication, stale data may exist temporarily; a completed write followed by a read meets the simulator's declared consistency guarantee.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field

@dataclass
class Replica:
    name: str
    up: bool = True
    delay: float = 0.0                              # seconds before a write lands
    data: dict[str, tuple[int, str]] = field(default_factory=dict)

@dataclass
class Cluster:
    replicas: list[Replica]
    w: int = 2
    r: int = 2
    now: float = 0.0                                # advanced by the test, not by sleep
    history: list[tuple] = field(default_factory=list)   # (op, key, value, start, end)

    def put(self, key: str, value: str) -> None:
        ...  # TODO: schedule the write on each up replica; succeed once w have applied it

    def get(self, key: str) -> str | None:
        ...  # TODO: ask r up replicas; return the highest-version value; record the op

def test_one_replica_down_write_still_succeeds(): ...
def test_two_replicas_down_write_fails(): ...
def test_completed_write_then_read_meets_the_guarantee(): ...`,
      explanation:
        "Bonus: add version numbers and a deterministic scheduler so you can replay a specific interleaving. Then feed your recorded history to is_linearizable(). Remember that picking the highest version is not enough to make arbitrary concurrent writes linearizable.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: What is the difference between eventual consistency, sequential consistency, and linearizability? Eventual consistency: replicas converge if updates stop and propagation succeeds. Sequential consistency: all operations appear in one total order that preserves each client's own program order. Linearizability: operations appear atomic and the order respects real time. Follow-up: can a system be sequentially consistent but not linearizable? Yes. Sequential consistency does not require the global order to respect real-time relationships between operations on different clients, so a read that starts after another client's write completes may still return the old value.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Replication improves resilience, but it also creates new correctness obligations. The more copies of data a system maintains, the more carefully it must define what clients are allowed to observe.",
    },
  ],
  simulationId: "sim-replication-and-quorums-01",
  quizId: "quiz-replication-and-quorums-01",
  tags: [
    "replication",
    "quorums",
    "linearizability",
    "consistency-models",
    "asyncio",
    "weakref",
    "pytest-fixtures",
  ],
  published: true,
  version: 1,
});
