import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 9 (October 24, 2026). Issue #18. */
export const dataDistributionAndRepairLesson = LessonSchema.parse({
  id: "lesson-data-distribution-and-repair-01",
  slug: "data-distribution-and-repair",
  title: "Redundancy Is Not Resilience: Hash Rings, Anti-Entropy, and Partial Failures",
  summary:
    "October 24 engineering lab: consistent hashing, anti-entropy repair, partial results with completeness metadata, AsyncExitStack, cached_property, and AsyncMock.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 55,
  learningObjectives: [
    "Partition keys with a consistent-hash ring and measure how many move when a node joins",
    "Detect and repair divergent replicas cheaply, and define a policy for conflicting versions",
    "Return partial results that consumers can recognize as incomplete",
    "Clean up a dynamic set of async resources even when initialization fails halfway",
    "Cache derived values with cached_property and know when the cache goes stale",
    "Verify that async dependencies were awaited, not just called",
  ],
  prerequisites: [
    "Copies Have Obligations: Quorums, Replication Lag, and Linearizability",
    "Fail Closed or Degrade Gracefully?",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Yesterday's lab put several copies of the data in place. Today asks what happens next: how keys are spread across nodes as the cluster grows, how a replica that missed updates catches up, and what an API should say when one of its sources is down. Having copies is redundancy. Detecting divergence, repairing it, and proving that recovery works is resilience.",
    },

    // 1. Consistent hashing
    {
      type: "text",
      content:
        "1. Consistent hashing. A consistent-hash ring places nodes at points on a circle of hash values; each key belongs to the first node clockwise from its own hash. When a node joins, it takes over only the keys between it and its neighbour. With modulo partitioning (hash(key) % nodes), changing the node count reassigns almost every key.",
    },
    {
      type: "code",
      language: "python",
      code: `import bisect
import hashlib

def stable_hash(value: str) -> int:
    # Not hash(): str hashes are randomized per process (PYTHONHASHSEED).
    return int.from_bytes(hashlib.sha256(value.encode()).digest()[:8], "big")

class HashRing:
    def __init__(self, nodes: list[str], vnodes: int = 100):
        self._ring = sorted(
            (stable_hash(f"{node}#{i}"), node) for node in nodes for i in range(vnodes)
        )
        self._points = [point for point, _ in self._ring]

    def owner(self, key: str) -> str:
        index = bisect.bisect(self._points, stable_hash(key)) % len(self._ring)
        return self._ring[index][1]

KEYS = [f"CALL{i:05d}" for i in range(10_000)]

def moved(before, after) -> int:
    return sum(before(key) != after(key) for key in KEYS)

def test_adding_a_node_moves_few_keys():
    four = HashRing(["n1", "n2", "n3", "n4"])
    five = HashRing(["n1", "n2", "n3", "n4", "n5"])

    ring_moves = moved(four.owner, five.owner)
    modulo_moves = moved(lambda k: f"n{stable_hash(k) % 4 + 1}",
                         lambda k: f"n{stable_hash(k) % 5 + 1}")

    assert ring_moves < 0.30 * len(KEYS)          # ideal is 1/5 = 20%
    assert modulo_moves > 0.70 * len(KEYS)        # modulo reshuffles about 80%
    assert all(five.owner(k) in {four.owner(k), "n5"} for k in KEYS)  # only to the newcomer

def test_same_configuration_same_assignment():
    a, b = HashRing(["n1", "n2", "n3"]), HashRing(["n1", "n2", "n3"])
    assert all(a.owner(k) == b.owner(k) for k in KEYS)`,
      explanation:
        "Measured with these 10,000 keys: adding a fifth node moves 1,673 keys (16.7%, close to the ideal 1/5) on the ring and 8,061 (80.6%) with modulo. The third assertion checks a stronger property: every key that moves goes to the new node, never between old ones. The hash is SHA-256 because Python's built-in hash() of a string changes between processes, so two servers would disagree about ownership.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Basic consistent hashing does not guarantee balance. With one ring point per node, these keys split 758 / 2,385 / 3,230 / 3,627; with 100 virtual nodes each, 2,394 to 2,632. Virtual nodes (or weights for bigger machines) smooth the distribution. Test balance as well as movement.",
    },

    // 2. Anti-entropy
    {
      type: "text",
      content:
        "2. Anti-entropy. Replica B was offline while observation_42 went from version 3 to version 5. New writes will never fix that record, because nobody is writing it any more. An anti-entropy process compares replicas and repairs the differences. Comparing every record is expensive, so real systems compare digests first (Cassandra and Dynamo-style stores use Merkle trees) and only examine the ranges whose digests differ.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import pytest

def stable_hash(value: str) -> int:
    return int.from_bytes(hashlib.sha256(value.encode()).digest()[:8], "big")

Store = dict[str, tuple[int, str]]               # key -> (version, value)

def bucket_digests(data: Store, buckets: int = 16) -> list[str]:
    digests = [hashlib.sha256() for _ in range(buckets)]
    for key in sorted(data):
        digests[stable_hash(key) % buckets].update(f"{key}={data[key]}".encode())
    return [digest.hexdigest() for digest in digests]

def diverged_keys(a: Store, b: Store, buckets: int = 16) -> list[str]:
    da, db = bucket_digests(a, buckets), bucket_digests(b, buckets)
    suspect = {i for i in range(buckets) if da[i] != db[i]}   # compare 16 hashes first
    return sorted(k for k in a.keys() | b.keys()
                  if stable_hash(k) % buckets in suspect and a.get(k) != b.get(k))

class Conflict(Exception):
    pass

def repair(a: Store, b: Store) -> int:
    fixed = 0
    for key in diverged_keys(a, b):
        va, vb = a.get(key, (0, "")), b.get(key, (0, ""))
        if va[0] == vb[0]:
            raise Conflict(f"{key}: same version {va[0]}, different values")
        newest = max(va, vb)
        for replica in (a, b):
            if replica.get(key) != newest:
                replica[key] = newest
                fixed += 1
    return fixed

def test_reconnected_replica_is_detected_and_repaired():
    a = {f"observation_{i}": (1, "ok") for i in range(1_000)}
    b = dict(a)
    a["observation_42"] = (5, "kp 4.3")            # B was offline for these writes
    a["observation_77"] = (2, "kp 3.0")

    assert diverged_keys(a, b) == ["observation_42", "observation_77"]
    assert repair(a, b) == 2
    assert a == b
    assert repair(a, b) == 0                       # repeating the repair changes nothing

def test_concurrent_conflict_needs_a_policy():
    a, b = {"observation_9": (4, "kp 2.0")}, {"observation_9": (4, "kp 6.0")}
    with pytest.raises(Conflict):
        repair(a, b)`,
      explanation:
        "bucket_digests() is a one-level Merkle tree: 16 hashes summarize 1,000 records, and only keys in mismatched buckets are compared. The tests cover the brief's checklist: divergence detected, missing updates repaired, a second repair changes nothing, and conflicting concurrent updates follow an explicit policy (here: refuse and escalate) rather than silently picking one.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Highest-version-wins is a policy, not a law of nature. Two replicas that both accepted version 4 with different values during a partition need a defined rule: last-writer-wins with a tiebreaker, a merge function, keeping both as siblings for the application, or flagging for review. Write a test for whichever rule you choose.",
    },

    // 3. Partial failures
    {
      type: "text",
      content:
        "3. Partial failures. A forecast endpoint combines a solar data provider, a geomagnetic provider, and a propagation model. The geomagnetic provider times out; the other two answer. Whether the endpoint should fail or return what it has depends on its documented contract, but if it returns partial results, the response must say so. Fail Closed or Degrade Gracefully? covers when to degrade; this section covers how to make degradation visible.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from unittest.mock import AsyncMock

async def forecast(providers: dict, timeout: float) -> dict:
    async def call(name, fetch):
        try:
            async with asyncio.timeout(timeout):
                return name, await fetch(), None
        except TimeoutError:
            return name, None, "timeout"

    results = await asyncio.gather(*(call(n, f) for n, f in providers.items()))
    data = {name: value for name, value, error in results if error is None}
    missing = {name: error for name, value, error in results if error is not None}
    return {"data": data, "missing": missing, "complete": not missing}

async def never_answers():
    await asyncio.sleep(3600)

def test_one_provider_times_out():
    providers = {
        "solar": AsyncMock(return_value={"sfi": 142}),
        "geomagnetic": AsyncMock(side_effect=never_answers),
        "propagation": AsyncMock(return_value={"muf_mhz": 21.4}),
    }

    response = asyncio.run(forecast(providers, timeout=0.05))

    assert response["data"] == {"solar": {"sfi": 142}, "propagation": {"muf_mhz": 21.4}}
    assert response["missing"] == {"geomagnetic": "timeout"}
    assert response["complete"] is False            # consumers can see it is degraded`,
      explanation:
        "Each provider gets its own timeout, so one slow dependency cannot hold the whole response hostage. The response separates data from missing and carries a complete flag; a real API would add freshness (fetched_at) per source. AsyncMock(side_effect=never_answers) turns a mock into a dependency that hangs.",
    },

    // 4. AsyncExitStack
    {
      type: "text",
      content:
        "4. AsyncExitStack. async with handles a fixed number of resources. When the number is only known at runtime (one connection per shard, say), AsyncExitStack enters each context manager as you go and guarantees that everything entered so far is closed when the block exits, including when the third connection fails to open.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import AsyncExitStack
import pytest

class Connection:
    def __init__(self, name: str, log: list[str], fail: bool = False):
        self.name, self.log, self.fail = name, log, fail

    async def __aenter__(self):
        if self.fail:
            raise ConnectionError(f"{self.name} refused")
        self.log.append(f"open {self.name}")
        return self

    async def __aexit__(self, exc_type, exc, tb):
        self.log.append(f"close {self.name}")

async def open_all(names: list[str], log: list[str], fail_on: str | None = None):
    async with AsyncExitStack() as stack:
        connections = [
            await stack.enter_async_context(Connection(n, log, fail=(n == fail_on)))
            for n in names
        ]
        log.append(f"active {len(connections)}")

def test_failure_on_third_closes_the_first_two():
    log: list[str] = []
    with pytest.raises(ConnectionError):
        asyncio.run(open_all(["db1", "db2", "db3"], log, fail_on="db3"))
    assert log == ["open db1", "open db2", "close db2", "close db1"]   # reverse order

def test_happy_path_closes_everything():
    log: list[str] = []
    asyncio.run(open_all(["db1", "db2"], log))
    assert log == ["open db1", "open db2", "active 2", "close db2", "close db1"]`,
      explanation:
        "The failure test is the one that matters: db3 refuses, and the stack still closes db2 and db1, in reverse order. Without the stack, a list comprehension of manual __aenter__ calls would leak the first two connections.",
    },

    // 5. cached_property
    {
      type: "text",
      content:
        "5. functools.cached_property. The first access runs the method and stores the result in the instance __dict__; later accesses read the stored value directly. del removes it, so the next access recomputes.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import cached_property

class PropagationPath:
    def __init__(self, distance_km: float):
        self.distance_km = distance_km
        self.calculations = 0

    @cached_property
    def distance_miles(self) -> float:
        self.calculations += 1
        return self.distance_km * 0.621371

def test_computed_once_until_deleted():
    path = PropagationPath(1500)
    assert path.distance_miles == path.distance_miles
    assert path.calculations == 1

    del path.distance_miles                         # drop the cached value
    path.distance_miles
    assert path.calculations == 2

def test_does_not_notice_changes():
    path = PropagationPath(1500)
    before = path.distance_miles
    path.distance_km = 3000
    assert path.distance_miles == before            # stale: nothing invalidated it`,
      explanation:
        "The second test is the warning: changing distance_km does not invalidate distance_miles. Use cached_property only for values derived from data that does not change, or delete the cached attribute whenever its inputs change.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Since Python 3.12, cached_property has no lock, so two threads that access it at the same time can both run the computation. That is harmless for pure calculations, but not for methods with side effects such as opening a connection.",
    },

    // 6. AsyncMock
    {
      type: "text",
      content:
        "6. AsyncMock assertions. Recap from Recovery Is the Normal Path: AsyncMock returns awaitables, and side_effect makes it raise or hang. The distinction worth a test of its own is between calling a coroutine function and awaiting it. A forgotten await means the work never happens, yet assert_called_once_with() still passes.",
    },
    {
      type: "code",
      language: "python",
      code: `from unittest.mock import AsyncMock
import pytest

def test_called_is_not_the_same_as_awaited():
    client = AsyncMock()
    coroutine = client.get(42)                      # called, but never awaited

    client.get.assert_called_once_with(42)          # passes
    with pytest.raises(AssertionError):
        client.get.assert_awaited_once_with(42)     # catches the missing await
    coroutine.close()`,
      explanation:
        "Use the awaited assertions (assert_awaited_once_with, await_count) for async dependencies. These examples drive the event loop with asyncio.run(); with the pytest-asyncio plugin installed you can write async def tests marked @pytest.mark.asyncio instead.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a replication recovery simulator with three replicas of a key-value store. (1) Accept writes with increasing version numbers. (2) Allow one replica to become unavailable. (3) Keep accepting writes on the others. (4) Reconnect the unavailable replica. (5) Run anti-entropy to synchronize outdated records. (6) Verify that all replicas converge. Tests: healthy replication converges; during a temporary outage the remaining nodes continue; after recovery, anti-entropy repairs the stale records.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field

@dataclass
class Replica:
    name: str
    up: bool = True
    data: dict[str, tuple[int, str]] = field(default_factory=dict)

class Cluster:
    def __init__(self, names: list[str]):
        self.replicas = [Replica(n) for n in names]
        self.version = 0

    def write(self, key: str, value: str) -> int:
        ...  # TODO: next version; store on every replica that is up; return acks

    def anti_entropy(self) -> int:
        ...  # TODO: compare replicas, copy the newest version to stale ones; return repairs

def test_healthy_replication_converges(): ...
def test_outage_does_not_stop_writes(): ...
def test_recovery_repairs_stale_records(): ...`,
      explanation:
        "Bonus: let two replicas accept different values for the same key at the same version while they are partitioned, then write down an explicit resolution policy and test it. Do not assume that the largest version number always represents the correct value.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: What is the difference between replication and partitioning? Partitioning divides a dataset across nodes, so each node owns a subset. Replication keeps multiple copies of the same data for availability, fault tolerance, or read scaling. Production systems usually do both: the dataset is split into partitions, and each partition is replicated. Follow-up: what happens if a partition loses all of its replicas? That slice of the data is unavailable (other partitions keep working) until it is restored from another source such as a durable backup.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Redundancy is not the same as resilience. Multiple copies of data are useful, but resilience also requires detecting divergence, resolving conflicts, recovering from outages, and proving that recovery works.",
    },
  ],
  simulationId: "sim-data-distribution-and-repair-01",
  quizId: "quiz-data-distribution-and-repair-01",
  tags: [
    "partitioning",
    "consistent-hashing",
    "anti-entropy",
    "partial-failure",
    "asyncio",
    "functools",
    "mocking",
  ],
  published: true,
  version: 1,
});
