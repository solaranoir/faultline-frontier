import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 10 (October 25, 2026). Issue #19. */
export const testingAssumptionsLesson = LessonSchema.parse({
  id: "lesson-testing-assumptions-01",
  slug: "testing-assumptions",
  title: "Test the Assumptions: Hot Partitions, Safe Migrations, and Mutation Testing",
  summary:
    "October 25 engineering lab: hot partitions and key salting, read repair vs background repair, expand-contract migrations, TaskGroup cancellation edge cases, Annotated, and mutation testing.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 55,
  learningObjectives: [
    "Show with a skewed workload why more workers stop helping when one partition is hot",
    "Contrast read repair with background anti-entropy and test both",
    "Run old and new application versions against an expand-contract migration",
    "Predict how TaskGroup cancels siblings, and what goes wrong when a task swallows CancelledError",
    "Attach validation metadata to parameters with Annotated and test the boundaries",
    "Use mutation testing to check whether a test suite actually detects bugs",
  ],
  prerequisites: [
    "The Fifth Outpost: Consistent Hashing and Data Placement",
    "The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair",
    "TaskGroup: The Posse Stays Together",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Every design rests on assumptions. A partitioning scheme assumes load spreads evenly. A migration assumes old and new code can share a schema. A test suite assumes its assertions would notice a bug. Today's lab tests those assumptions directly, because systems that work under ordinary conditions often fail when the workload, the deployment, or the execution order changes.",
    },

    // 1. Hot partitions
    {
      type: "text",
      content:
        "1. Hot partitions. Partitioning by transmitter callsign spreads the Radio Atlas ingestion load, until one extremely active transmitter produces 40% of all observations. Its partition becomes a bottleneck that consistent hashing cannot fix, because hashing spreads keys, not traffic: every observation for that callsign still has the same key.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import random
from collections import Counter

def stable_hash(value: str) -> int:
    return int.from_bytes(hashlib.sha256(value.encode()).digest()[:8], "big")

PARTITIONS = 8

def synthetic_callsigns(n: int, seed: int = 7) -> list[str]:
    rng = random.Random(seed)                       # same skewed workload every run
    others = [f"K{i:04d}" for i in range(2_000)]
    return ["KK7QEA" if rng.random() < 0.40 else rng.choice(others) for _ in range(n)]

def partition_loads(keys: list[str]) -> Counter:
    return Counter(stable_hash(key) % PARTITIONS for key in keys)

def drain_seconds(loads: Counter, workers: int, per_worker_rate: int = 1_000) -> float:
    # One worker owns each partition, so a partition is never processed faster than one worker.
    per_worker = Counter()
    for partition, count in loads.items():
        per_worker[partition % workers] += count
    return max(per_worker.values()) / per_worker_rate

def test_more_workers_stop_helping_at_the_hot_partition():
    loads = partition_loads(synthetic_callsigns(100_000))
    assert max(loads.values()) >= 40_000                       # one partition has 40%+

    times = {w: drain_seconds(loads, w) for w in (2, 4, 8, 16)}
    assert times[16] == times[8] >= 40                         # floor set by the hot partition

def test_salting_the_hot_key_spreads_it():
    keys = synthetic_callsigns(100_000)
    salted = [f"{k}#{i % 8}" if k == "KK7QEA" else k for i, k in enumerate(keys)]
    before = drain_seconds(partition_loads(keys), 8)       # about 48 s
    after = drain_seconds(partition_loads(salted), 8)       # about 28 s: salts can share a partition
    assert after < 0.7 * before`,
      explanation:
        "The workload is synthetic but deterministic (a seeded Random), so the numbers are reproducible: the hot partition holds about 48,000 of 100,000 events. Going from 8 to 16 workers changes nothing, because one worker owns each partition. Salting the hot key (KK7QEA#0 to KK7QEA#7) spreads it across partitions and cuts the drain time from about 48 s to about 28 s; not 8x, because some salted keys hash to the same partition.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Salting a key gives up per-key ordering: KK7QEA#3 and KK7QEA#5 are consumed independently. That is fine for independent observations and wrong for events that must be applied in order. Sometimes the right fix is a different partitioning key altogether.",
    },

    // 2. Read repair
    {
      type: "text",
      content:
        "2. Read repair vs background anti-entropy. Both repair stale replicas; they differ in when. Read repair fixes a stale copy when a read happens to touch it. Background anti-entropy (The Missing Dispatches) sweeps all data whether or not anyone reads it. Replica C is at version 5 of obs-1 and version 1 of obs-2 while A and B are ahead.",
    },
    {
      type: "code",
      language: "python",
      code: `Replica = dict[str, tuple[int, str]]               # key -> (version, value)

def read_with_repair(replicas: list[Replica], key: str) -> str:
    newest = max(replica.get(key, (0, "")) for replica in replicas)
    for replica in replicas:
        if replica.get(key) != newest:
            replica[key] = newest                    # repair the stale copy on the read path
    return newest[1]

def background_repair(replicas: list[Replica]) -> int:
    repaired = 0
    for key in set().union(*replicas):
        newest = max(replica.get(key, (0, "")) for replica in replicas)
        for replica in replicas:
            if replica.get(key) != newest:
                replica[key] = newest
                repaired += 1
    return repaired

def three_replicas() -> list[Replica]:
    a = {"obs-1": (7, "kp 4.3"), "obs-2": (3, "kp 2.0")}
    b = dict(a)
    c = {"obs-1": (5, "kp 3.7"), "obs-2": (1, "kp 1.0")}   # C missed updates to both
    return [a, b, c]

def test_read_repairs_only_what_it_reads():
    replicas = three_replicas()
    assert read_with_repair(replicas, "obs-1") == "kp 4.3"
    assert replicas[2]["obs-1"] == (7, "kp 4.3")         # repaired
    assert replicas[2]["obs-2"] == (1, "kp 1.0")         # never read, still stale

def test_background_repair_needs_no_reads():
    replicas = three_replicas()
    assert background_repair(replicas) == 2
    assert replicas[0] == replicas[1] == replicas[2]`,
      explanation:
        "The first test pins down the limitation of read repair: obs-2 was never read, so it stays stale. Rarely read data needs the background process. Most systems run both: read repair keeps hot data consistent quickly, anti-entropy guarantees everything converges eventually.",
    },

    // 3. Migrations
    {
      type: "text",
      content:
        "3. Zero-downtime migrations. During a rolling deploy, old and new application versions run at the same time against the same database. To rename signal_db to signal_strength_db safely, use expand-contract: (1) add the new column; (2) deploy code that writes both and reads the new one with a fallback; (3) backfill existing rows; (4) switch all reads to the new column; (5) drop the old column only after every old version is retired.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import pytest

def old_save(db, obs_id: int, value: float) -> None:          # v1: knows only signal_db
    db.execute("INSERT INTO observations (id, signal_db) VALUES (?, ?)", (obs_id, value))

def old_load(db, obs_id: int) -> float:
    return db.execute("SELECT signal_db FROM observations WHERE id = ?", (obs_id,)).fetchone()[0]

def new_save(db, obs_id: int, value: float) -> None:          # v2: writes both during the migration
    db.execute("INSERT INTO observations (id, signal_db, signal_strength_db) VALUES (?, ?, ?)",
               (obs_id, value, value))

def new_load(db, obs_id: int) -> float:
    return db.execute("SELECT COALESCE(signal_strength_db, signal_db) FROM observations "
                      "WHERE id = ?", (obs_id,)).fetchone()[0]

def expand(db) -> None:
    db.execute("ALTER TABLE observations ADD COLUMN signal_strength_db REAL")

def backfill(db) -> int:
    return db.execute("UPDATE observations SET signal_strength_db = signal_db "
                      "WHERE signal_strength_db IS NULL").rowcount

@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, signal_db REAL)")
    old_save(connection, 1, -12.5)                  # data written before the migration
    expand(connection)
    yield connection
    connection.close()

def test_both_versions_work_on_the_expanded_schema(db):
    old_save(db, 2, -9.0)                          # an old pod is still running
    new_save(db, 3, -3.5)

    assert [new_load(db, i) for i in (1, 2, 3)] == [-12.5, -9.0, -3.5]
    assert [old_load(db, i) for i in (1, 2, 3)] == [-12.5, -9.0, -3.5]

def test_backfill_is_correct_and_repeatable(db):
    old_save(db, 2, -9.0)
    assert backfill(db) == 2
    assert backfill(db) == 0
    assert db.execute("SELECT count(*) FROM observations "
                      "WHERE signal_strength_db IS NOT signal_db").fetchone() == (0,)`,
      explanation:
        "The fixture builds the intermediate schema with a row written before the migration. The tests then run both versions' read and write paths against it, which is exactly the situation a rolling deploy creates, and check that the backfill is correct and safe to run twice (it will be, after a deploy is retried).",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "A migration is not safe because it succeeds. It is safe if every application version that can be running at the same time keeps working at every step. Test each intermediate schema with each live version.",
    },

    // 4. TaskGroup cancellation
    {
      type: "text",
      content:
        "4. TaskGroup cancellation edge cases. TaskGroup: The Posse Stays Together covered the basics: when one child raises, the group cancels the others and raises an ExceptionGroup. The edge cases are about what cancelled tasks do next. A task that re-raises CancelledError after cleanup lets the group finish promptly. A task that catches and swallows it keeps running, delays the whole group, and can perform side effects after everyone assumed it had stopped.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import time
import pytest

async def worker(name: str, log: list[str], fail_after: float | None = None):
    try:
        await asyncio.sleep(fail_after if fail_after is not None else 5)
        if fail_after is not None:
            raise ConnectionError(f"{name} failed")
    except asyncio.CancelledError:
        log.append(f"{name}: cancelled")
        raise                                       # let cancellation finish
    finally:
        log.append(f"{name}: cleanup")

async def stubborn(log: list[str]):
    try:
        await asyncio.sleep(5)
    except asyncio.CancelledError:
        await asyncio.sleep(0.2)                    # swallows cancellation, keeps working
        log.append("stubborn: wrote after cancel")

async def run(*coroutines):
    async with asyncio.TaskGroup() as group:
        for coroutine in coroutines:
            group.create_task(coroutine)

def test_failure_cancels_siblings_and_cleanup_runs():
    log: list[str] = []
    started = time.monotonic()
    with pytest.raises(ExceptionGroup) as info:
        asyncio.run(run(worker("API", log, fail_after=0.01), worker("Database", log)))

    assert time.monotonic() - started < 1           # did not wait 5 s for Database
    assert info.group_contains(ConnectionError)
    assert log == ["API: cleanup", "Database: cancelled", "Database: cleanup"]

def test_swallowed_cancellation_delays_the_group_and_leaks_work():
    log: list[str] = []
    started = time.monotonic()
    with pytest.raises(ExceptionGroup):
        asyncio.run(run(worker("API", log, fail_after=0.01), stubborn(log)))

    assert time.monotonic() - started >= 0.2        # the group had to wait for it
    assert "stubborn: wrote after cancel" in log    # a side effect after cancellation`,
      explanation:
        "Both tests assert timing and effects, not just the exception type. The second shows the cost of swallowing cancellation: the group waits for the stubborn task, and its write happens after the failure. info.group_contains() (pytest 8+) checks for an exception type anywhere inside the group.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "If you catch CancelledError for cleanup, re-raise it. Use finally for cleanup that must always run. Suppress cancellation only in the narrow case where you are the one who cancelled the task and you are awaiting its end (see contextlib.suppress in a later lab).",
    },

    // 5. Annotated
    {
      type: "text",
      content:
        "5. typing.Annotated. Annotated[int, Query(ge=1, le=100)] is still an int to a type checker; the extra metadata is for frameworks. FastAPI reads it to validate the parameter and document it in OpenAPI, which keeps the signature readable and the default value in the normal place.",
    },
    {
      type: "code",
      language: "python",
      code: `from typing import Annotated
from fastapi import FastAPI, Query
from fastapi.testclient import TestClient

app = FastAPI()

@app.get("/observations")
def get_observations(limit: Annotated[int, Query(ge=1, le=100)] = 20):
    return {"limit": limit}

client = TestClient(app)

def test_limit_boundaries():
    assert client.get("/observations").json() == {"limit": 20}
    assert client.get("/observations", params={"limit": 100}).status_code == 200
    assert client.get("/observations", params={"limit": 101}).status_code == 422
    assert client.get("/observations", params={"limit": 0}).status_code == 422`,
      explanation:
        "Test both sides of every boundary: 100 accepted, 101 rejected with 422, and the lower bound too. Boundary tests are exactly what the next section checks for.",
    },

    // 6. Mutation testing
    {
      type: "text",
      content:
        "6. Mutation testing. Coverage tells you which lines ran, not whether any assertion would fail if they were wrong. A mutation-testing tool makes small changes to your code (> becomes >=, + becomes -, a return value is replaced) and reruns your tests. A mutant that no test catches is said to survive, and usually points at a missing assertion. The example below does one mutation by hand with the ast module to show the mechanism.",
    },
    {
      type: "code",
      language: "python",
      code: `import ast

SOURCE = """
def is_valid_frequency(frequency):
    return frequency > 0
"""

class GreaterToGreaterOrEqual(ast.NodeTransformer):
    def visit_Compare(self, node):
        node.ops = [ast.GtE() if isinstance(op, ast.Gt) else op for op in node.ops]
        return node

def load(tree):
    namespace = {}
    exec(compile(ast.fix_missing_locations(tree), "<module>", "exec"), namespace)
    return namespace["is_valid_frequency"]

original = load(ast.parse(SOURCE))
mutant = load(GreaterToGreaterOrEqual().visit(ast.parse(SOURCE)))

def weak_suite(fn) -> bool:
    return fn(14.074) is True and fn(-1.0) is False

def strong_suite(fn) -> bool:
    return weak_suite(fn) and fn(0) is False         # the boundary case

def test_weak_suite_lets_the_mutant_survive():
    assert weak_suite(original) and weak_suite(mutant)

def test_boundary_test_kills_the_mutant():
    assert strong_suite(original) and not strong_suite(mutant)`,
      explanation:
        "The weak suite has 100% coverage of is_valid_frequency and still cannot tell > from >=. Adding the boundary case kills the mutant. In practice, run a tool such as mutmut on a small, well-tested module and review the surviving mutants: each one is either a missing test or an equivalent change that does not matter.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Test a token-bucket rate limiter's boundaries. Capacity 10, refill 2 tokens per second, 1 token per accepted request, and an injected clock instead of real sleeps. Write tests for: 10 immediate requests, all accepted; an 11th immediate request, rejected; after advancing the clock 1 second, 2 tokens available; after 100 seconds, the bucket is capped at 10; zero elapsed time, no refill; negative elapsed time (the clock went backwards), no tokens created.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections.abc import Callable
import pytest

class TokenBucket:
    def __init__(self, capacity: int, refill_per_second: float, clock: Callable[[], float]):
        self.capacity = capacity
        self.rate = refill_per_second
        self.clock = clock
        self.tokens = float(capacity)
        self.last = clock()

    def _refill(self) -> None:
        now = self.clock()
        elapsed = max(0.0, now - self.last)          # a clock that goes backwards adds nothing
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = max(self.last, now)

    def allow(self) -> bool:
        self._refill()
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now

@pytest.fixture
def clock():
    return FakeClock()

@pytest.fixture
def bucket(clock):
    return TokenBucket(capacity=10, refill_per_second=2, clock=clock)

def test_ten_immediate_requests_are_accepted(bucket): ...
def test_eleventh_immediate_request_is_rejected(bucket): ...
def test_one_second_refills_two_tokens(bucket, clock): ...
def test_refill_is_capped_at_capacity(bucket, clock): ...
def test_zero_elapsed_time_adds_nothing(bucket, clock): ...
def test_clock_going_backwards_creates_no_tokens(bucket, clock): ...`,
      explanation:
        "The implementation is given; your job is the tests. Bonus: run mutmut against the bucket and see whether your tests catch changes to the comparison in allow(), the refill calculation, and the min() cap. Compare with the property-based tests in Recovery Is the Normal Path.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your service passes every unit test, but production latency spikes when traffic increases. How would you investigate? Separate correctness from performance. (1) Look at latency percentiles, especially p95 and p99, not the average. (2) Check request rates, queue depths, connection pools, and resource utilization. (3) Find out whether one partition, dependency, or endpoint is disproportionately loaded. (4) Reproduce the workload with a realistic traffic distribution, including skew. (5) Use controlled load and failure tests to verify the fix. A system can be functionally correct and still fail its performance and availability requirements.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Test the assumptions your architecture depends on, not just the functions you have written. A migration assumes backward compatibility, a partitioning strategy assumes acceptable load distribution, and a test suite assumes its assertions can detect meaningful bugs. The strongest tests challenge those assumptions directly.",
    },
  ],
  simulationId: "sim-testing-assumptions-01",
  quizId: "quiz-testing-assumptions-01",
  tags: [
    "partitioning",
    "read-repair",
    "migrations",
    "taskgroup",
    "fastapi",
    "mutation-testing",
    "rate-limiting",
  ],
  published: true,
  version: 1,
});
