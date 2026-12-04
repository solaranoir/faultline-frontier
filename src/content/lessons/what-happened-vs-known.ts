import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 19 (November 3). Issue #29. */
export const whatHappenedLesson = LessonSchema.parse({
  id: "lesson-what-happened-vs-known-01",
  slug: "what-happened-vs-known",
  title: "What Happened vs What Is Known: Delivery Gaps, Skewed Clocks, and Read-Your-Writes",
  summary:
    "Edition 19: idempotent consumers that survive the outbox delivery gap, leases decided by one clock, consistency tokens for read-your-writes, Condition re-checks, object vs resource lifetime, and subprocess-isolated tests.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 45,
  learningObjectives: [
    "Commit a consumer's deduplication marker and business effect atomically, and prove why they must be one transaction",
    "Show why workers with skewed clocks disagree about a lease, and move the decision to one authoritative clock",
    "Route reads with a consistency token so a client always sees its own writes",
    "Explain why a woken Condition waiter must re-check its predicate",
    "Separate object lifetime from resource lifetime with weakref.finalize and explicit close()",
    "Isolate process-level behavior in tests with subprocess, an explicit environment, and a timeout",
  ],
  prerequisites: [
    "Atomicity Has Boundaries: Isolation, Outboxes, and Replay Safety",
    "Copies Have Obligations: Quorums, Replication Lag, and Linearizability",
    "The Expiring Claim: Leases, Clocks, Deadlocks, and Transaction Retries",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A committed transaction, an acknowledged broker message, and an updated replica are three different events, and each component only knows about some of them. Edition 19 returns to three topics from earlier modules and looks at the gaps between them: what one part of the system did and what another part knows it did. Each section builds on an earlier module and links to it rather than repeating it.",
    },

    // 1. Outbox gap
    {
      type: "text",
      content:
        "1. The outbox delivery gap, from the consumer's side. Atomicity Has Boundaries showed that the outbox gives at-least-once delivery: if the publisher crashes after the broker accepts an event but before marking it published, it sends the event again on restart. That module said the consumer must be idempotent. Here is the detail that makes it work: the consumer's processed-event marker and its business effect must commit in the same transaction.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest

def make_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE processed_events (event_id TEXT PRIMARY KEY);
        CREATE TABLE station_totals (station TEXT PRIMARY KEY, observations INTEGER);
        INSERT INTO station_totals VALUES ('station-7', 0);
    """)
    return db

def handle(db, event: dict, crash_between: bool = False) -> str:
    with db:                                  # marker and effect commit together
        inserted = db.execute(
            "INSERT INTO processed_events VALUES (?) ON CONFLICT (event_id) DO NOTHING",
            (event["event_id"],)).rowcount
        if not inserted:
            return "duplicate"
        db.execute("UPDATE station_totals SET observations = observations + 1 "
                   "WHERE station = ?", (event["station"],))
        if crash_between:
            raise RuntimeError("consumer crashed before commit")
    return "applied"

def handle_in_two_steps(db, event: dict, crash_between: bool = False) -> str:
    with db:                                  # marker committed on its own...
        if not db.execute("INSERT INTO processed_events VALUES (?) ON CONFLICT DO NOTHING",
                          (event["event_id"],)).rowcount:
            return "duplicate"
    if crash_between:
        raise RuntimeError("consumer crashed between the two commits")
    with db:                                  # ...and the effect afterwards
        db.execute("UPDATE station_totals SET observations = observations + 1")
    return "applied"

def total(db) -> int:
    return db.execute("SELECT observations FROM station_totals").fetchone()[0]

EVENT = {"event_id": "observation-123", "station": "station-7"}

def test_redelivery_applies_the_effect_once():
    db = make_db()
    assert [handle(db, EVENT), handle(db, EVENT)] == ["applied", "duplicate"]
    assert total(db) == 1

def test_a_crash_rolls_back_marker_and_effect_together():
    db = make_db()
    with pytest.raises(RuntimeError):
        handle(db, EVENT, crash_between=True)
    assert handle(db, EVENT) == "applied"     # the redelivery is not mistaken for a duplicate
    assert total(db) == 1

def test_separate_commits_lose_the_effect():
    db = make_db()
    with pytest.raises(RuntimeError):
        handle_in_two_steps(db, EVENT, crash_between=True)
    assert handle_in_two_steps(db, EVENT) == "duplicate"
    assert total(db) == 0                     # marked processed, never applied`,
      explanation:
        "The first test is the duplicate the publisher crash produces: the second delivery hits the PRIMARY KEY and does nothing. The second test crashes the consumer mid-way; marker and effect roll back together, so the redelivery is applied once. The third test commits them separately and crashes between the commits: the event is marked processed but never applied, which is worse than a duplicate because nothing will ever retry it.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Fault-inject both sides. On the publisher, crash right after the broker acknowledges and before marking the event published, then restart it. On the consumer, crash between the dedupe insert and the effect. Each crash point needs its own test.",
    },

    // 2. Skewed clocks
    {
      type: "text",
      content:
        "2. Clock skew and leases. If each worker decides for itself whether a lease has expired, using its own wall clock, a worker 5 seconds fast takes over while one 3 seconds slow still believes it owns the lease. Synchronizing clocks better narrows the window but never closes it. The fix is structural: one authoritative component decides expiry with its own clock, and fencing tokens (The Expiring Claim) make any worker that disagrees harmless.",
    },
    {
      type: "code",
      language: "python",
      code: `LEASE_EXPIRES_AT = 1_000.0          # wall-clock seconds, written by whoever took the lease

def expired_by_local_clock(local_now: float) -> bool:
    return local_now >= LEASE_EXPIRES_AT

class Coordinator:
    """The only place that decides expiry, using its own clock."""
    def __init__(self, clock):
        self.clock, self.owner, self.expires_at, self.token = clock, None, 0.0, 0

    def acquire(self, worker: str, ttl: float) -> int | None:
        now = self.clock()
        if self.owner is not None and now < self.expires_at:
            return None
        self.owner, self.expires_at, self.token = worker, now + ttl, self.token + 1
        return self.token

def test_skewed_workers_disagree_about_the_same_lease():
    true_time = 997.0
    worker_a = true_time + 5        # clock 5 s ahead
    worker_b = true_time - 3        # clock 3 s behind
    assert expired_by_local_clock(worker_a) is True     # A takes over
    assert expired_by_local_clock(worker_b) is False    # B still thinks it owns it

def test_the_coordinator_ignores_worker_clocks():
    coordinator_time = [0.0]
    coordinator = Coordinator(lambda: coordinator_time[0])
    assert coordinator.acquire("B", ttl=10) == 1
    coordinator_time[0] = 7.0       # whatever A's clock says, the coordinator says 7 s
    assert coordinator.acquire("A", ttl=10) is None
    coordinator_time[0] = 10.0
    assert coordinator.acquire("A", ttl=10) == 2        # B's writes now carry a stale token`,
      explanation:
        "The first test reproduces the disagreement with two injected offsets. In the second, the workers' clocks do not appear at all: only the coordinator's time decides, so positive or negative worker skew cannot change the outcome. Use time.monotonic() for elapsed time inside one process, since it never jumps when the wall clock is adjusted, but never compare monotonic readings between machines: each has its own arbitrary starting point.",
    },

    // 3. Read-your-writes
    {
      type: "text",
      content:
        "3. Read-your-writes with a consistency token. Out of Time tested read-after-write with bounded polling, and Copies Have Obligations reproduced replication lag. A production pattern: the write returns the primary's commit position as a token. The client sends it with later reads, and the router uses a replica only if that replica has applied at least that position, otherwise the primary. The writer always sees its own write; other clients may still read slightly stale data, which is often acceptable.",
    },
    {
      type: "code",
      language: "python",
      code: `class Primary:
    def __init__(self):
        self.data, self.position = {}, 0

    def write(self, key, value) -> int:
        self.position += 1
        self.data[key] = value
        return self.position            # returned to the client as a consistency token

class Replica:
    def __init__(self):
        self.data, self.applied = {}, 0

    def apply_up_to(self, primary: Primary, position: int) -> None:
        self.data = dict(primary.data) if position >= primary.position else self.data
        self.applied = position

class Router:
    def __init__(self, primary: Primary, replica: Replica):
        self.primary, self.replica, self.primary_reads = primary, replica, 0

    def read(self, key, min_position: int = 0):
        if self.replica.applied >= min_position:
            return self.replica.data.get(key)          # caught up: the cheap path
        self.primary_reads += 1
        return self.primary.data.get(key)              # behind: read the primary

def test_the_writer_sees_its_write_while_others_may_read_stale():
    primary, replica = Primary(), Replica()
    router = Router(primary, replica)
    token = primary.write("observation-123", {"signal_db": -12})   # 201 Created + token

    assert router.read("observation-123") is None                 # anonymous read: replica, stale
    assert router.read("observation-123", min_position=token) == {"signal_db": -12}
    assert router.primary_reads == 1

    replica.apply_up_to(primary, token)                            # replication catches up
    assert router.read("observation-123", min_position=token) == {"signal_db": -12}
    assert router.primary_reads == 1                               # back on the replica`,
      explanation:
        "After the write, an anonymous read on the lagging replica still returns nothing, while the read carrying the token goes to the primary and finds the observation. Once the replica applies that position, token reads return to the replica, and the primary-read counter shows it. PostgreSQL exposes the needed positions as WAL LSNs: pg_current_wal_lsn() on the primary and pg_last_wal_replay_lsn() on a replica.",
    },

    // 4. Condition
    {
      type: "text",
      content:
        "4. asyncio.Condition: wake-ups are hints. Copies Have Obligations introduced Condition and wait_for(). The reason wait_for() exists: being woken only means the state may have changed. With notify_all() and one new item, every waiter wakes, and all but the first find the queue empty again.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def two_consumers_one_item(use_wait_for: bool):
    queue, condition, results = [], asyncio.Condition(), []

    async def consumer(name: str) -> None:
        async with condition:
            if use_wait_for:
                await condition.wait_for(lambda: queue)   # re-checks after every wake-up
            else:
                await condition.wait()                    # assumes "woken" means "ready"
            results.append((name, queue.pop(0) if queue else "EMPTY"))

    tasks = [asyncio.create_task(consumer(n)) for n in ("c1", "c2")]
    await asyncio.sleep(0)                                # both are waiting
    async with condition:
        queue.append("observation-123")
        condition.notify_all()                            # wakes both; only one item
    await asyncio.sleep(0.01)
    for task in tasks:
        task.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    return results

def test_waking_up_does_not_mean_the_state_is_still_true():
    assert asyncio.run(two_consumers_one_item(use_wait_for=False)) == [
        ("c1", "observation-123"), ("c2", "EMPTY")]

def test_wait_for_sends_the_second_consumer_back_to_sleep():
    assert asyncio.run(two_consumers_one_item(use_wait_for=True)) == [
        ("c1", "observation-123")]`,
      explanation:
        "With plain wait(), the second consumer wakes, assumes an item is there, and finds none (EMPTY here; IndexError in code that pops without checking). With wait_for(), it re-checks the predicate, finds it false, and goes back to waiting. notify() wakes one waiter, but the predicate can still be false by the time it runs, so always use wait_for() or a while loop.",
    },

    // 5. weakref
    {
      type: "text",
      content:
        "5. Object lifetime vs resource lifetime. Copies Have Obligations used WeakValueDictionary for registries that should not keep objects alive. The opposite mistake is relying on garbage collection to release resources. weakref.finalize is a useful safety net, but it runs when the object dies, and one forgotten reference keeps it alive indefinitely. Sockets and database connections need an explicit close().",
    },
    {
      type: "code",
      language: "python",
      code: `import gc
import weakref

OPEN_SOCKETS = set()

class Connection:
    live = weakref.WeakSet()                     # diagnostics: does not keep anything alive

    def __init__(self, name: str):
        self.name = name
        OPEN_SOCKETS.add(name)
        self._finalizer = weakref.finalize(self, OPEN_SOCKETS.discard, name)  # safety net
        Connection.live.add(self)

    def close(self) -> None:
        self._finalizer()                        # runs once; later calls do nothing

def test_explicit_close_releases_the_resource_now():
    conn = Connection("db-1")
    conn.close()
    assert "db-1" not in OPEN_SOCKETS            # the object still exists; the socket does not
    assert conn in Connection.live

def test_object_lifetime_decides_when_the_safety_net_runs():
    conn = Connection("db-2")
    keeper = [conn]                              # some forgotten list still holds it
    del conn
    gc.collect()
    assert "db-2" in OPEN_SOCKETS                # still open: a strong reference remains
    keeper.clear()
    gc.collect()
    assert "db-2" not in OPEN_SOCKETS            # closed only when the object finally died
    assert len(Connection.live) == 0`,
      explanation:
        "Calling close() runs the finalizer immediately: the socket is released even though the Connection object still exists. In the second test a forgotten list keeps the connection, and its socket, alive after del; only when the last reference goes does the finalizer run. A WeakSet of live connections gives diagnostics without changing any of this.",
    },

    // 6. Subprocess isolation
    {
      type: "text",
      content:
        "6. Subprocess isolation in pytest. Exit codes, signal handling, environment variables, and module-level configuration all belong to the process. Testing them in the pytest process either cannot work (sys.exit stops the test) or leaks state into other tests. Run them in a child process with a tmp_path config file, an explicit environment, and a timeout.",
    },
    {
      type: "code",
      language: "python",
      code: `import json
import subprocess
import sys

WORKER = """
import json, os, sys
config = json.load(open(os.environ["WORKER_CONFIG"]))
if config.get("batch_size", 0) <= 0:
    print("invalid batch_size", file=sys.stderr)
    sys.exit(2)
print(json.dumps({"env": sorted(k for k in os.environ if k.startswith("WORKER_"))}))
"""

def run_worker(tmp_path, config: dict) -> subprocess.CompletedProcess:
    script = tmp_path / "worker.py"
    script.write_text(WORKER)
    config_file = tmp_path / "config.json"
    config_file.write_text(json.dumps(config))
    return subprocess.run(
        [sys.executable, "-I", str(script)],
        env={"WORKER_CONFIG": str(config_file)},     # explicit: nothing leaks in
        capture_output=True, text=True, timeout=10, check=False,
    )

def test_invalid_configuration_exits_with_status_2(tmp_path):
    result = run_worker(tmp_path, {"batch_size": 0})
    assert result.returncode == 2
    assert "invalid batch_size" in result.stderr

def test_valid_configuration_sees_only_the_environment_it_was_given(tmp_path, monkeypatch):
    monkeypatch.setenv("WORKER_DEBUG", "1")          # set in the test process...
    result = run_worker(tmp_path, {"batch_size": 50})
    assert result.returncode == 0
    assert json.loads(result.stdout)["env"] == ["WORKER_CONFIG"]   # ...not in the worker`,
      explanation:
        "env={...} replaces the environment instead of inheriting it, so the WORKER_DEBUG variable set in the test process never reaches the worker; the second test proves it. -I runs Python in isolated mode, ignoring PYTHON* variables and the user's site-packages. timeout turns a hung worker into a failed test. For crash tests, run the real worker module the same way.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: a crash-safe outbox publisher. Store events as {\"event_id\": \"observation-123\", \"payload\": {\"signal_db\": -12}, \"published\": False}. The publisher sends unpublished events to a fake broker and marks each published only after the broker acknowledges it. Write three tests: (1) normal publication: delivered and marked published; (2) broker unavailable: the event stays unpublished for the next run; (3) crash after the broker acknowledges: run the publisher again, the event is delivered twice, and the consumer from section 1 applies the effect once.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus: move the store to SQLite and save the observation and its outbox event in one transaction. Then run two publishers at once and make them claim events with a conditional UPDATE (The Last Item Problem) so each event is sent by only one of them.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your service commits a transaction and publishes an event, but downstream systems occasionally process the same event twice. How do you investigate and fix it? Look at the boundary between the broker's acknowledgment and the update of the event's published status; a crash there resends an event the broker already has. Keep at-least-once delivery, give events stable IDs, and make consumers idempotent with a uniqueness constraint, committing the dedupe record and the business effect in one transaction. Prove it with a fault-injection test that crashes the publisher right after the acknowledgment. Reliable delivery and exactly-once business effects are separate guarantees.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Distributed systems must tolerate uncertainty between what happened and what another component knows happened. A commit, a broker acknowledgment, and a visible replica update are three different events; make the boundaries between them explicit and testable.",
    },
  ],
  simulationId: "sim-what-happened-vs-known-01",
  quizId: "quiz-what-happened-vs-known-01",
  tags: [
    "outbox",
    "idempotency",
    "clock-skew",
    "read-your-writes",
    "asyncio",
    "weakref",
    "pytest",
  ],
  published: true,
  version: 1,
});
