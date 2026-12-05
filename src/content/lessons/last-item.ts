import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 16 (October 31), Edition 17 (November 1), and the November 22 daily. Issues #25, #27, #50. */
export const lastItemLesson = LessonSchema.parse({
  id: "lesson-last-item-01",
  slug: "last-item",
  title: "The Last Item Problem: Invariants Across Rows and Requests",
  summary:
    "Three briefs, one module: lost updates, compare-and-swap, the ABA problem, write skew, check-then-insert races, overselling, saga compensation, and the asyncio tools around them. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 70,
  learningObjectives: [
    "Reproduce a lost update deterministically with a barrier, and prevent it with an atomic statement",
    "Claim work with compare-and-swap, and use a version to defeat the ABA problem",
    "Recognize write skew, which per-record version checks cannot stop, and choose a fix",
    "Replace check-then-insert with database-enforced uniqueness, and detect conflicting duplicates",
    "Make saga compensation durable and idempotent",
    "Use asyncio.Lock, asyncio.Event, gather(), and suppress() knowing exactly what each one does not do",
    "Keep test setup small with fixture factories and parametrized fault matrices",
  ],
  prerequisites: [
    "Correct at the Boundary: Lost Updates, Traces, and Contracts",
    "Recovery Is the Normal Path: Sagas, Clock Skew, and Type Safety",
    "Duplicate Writes: The Phantom POST",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Radio Atlas has one antenna kit left in stock and twenty buyers clicking Checkout at the same moment. Three briefs (October 31, November 1, and November 22) ask the same question from different angles: what happens when several workers change related data at the same time? The answer depends on whether your protection covers the whole operation or only one row. This module ends with a graded challenge: The Last Item Problem.",
    },

    // 1. Lost update
    {
      type: "text",
      content:
        "1. Reproduce the lost update on purpose. Correct at the Boundary showed lost updates with version checks. A concurrency test that depends on timing luck passes on your laptop and fails in production. Use a barrier so both workers read before either writes, and the dangerous order happens on every run.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading

def setup(path) -> None:
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE counters (id INTEGER PRIMARY KEY, value INTEGER)")
        db.execute("INSERT INTO counters VALUES (1, 10)")

def read_modify_write(path, barrier: threading.Barrier) -> None:
    db = sqlite3.connect(path, isolation_level=None, timeout=5)
    (value,) = db.execute("SELECT value FROM counters WHERE id = 1").fetchone()
    barrier.wait()                             # force: both read before either writes
    db.execute("UPDATE counters SET value = ? WHERE id = 1", (value + 1,))

def atomic_increment(path, barrier: threading.Barrier) -> None:
    db = sqlite3.connect(path, isolation_level=None, timeout=5)
    barrier.wait()
    db.execute("UPDATE counters SET value = value + 1 WHERE id = 1")

def run_two(path, worker) -> int:
    barrier = threading.Barrier(2)
    threads = [threading.Thread(target=worker, args=(path, barrier)) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return sqlite3.connect(path).execute("SELECT value FROM counters").fetchone()[0]

def test_barrier_reproduces_the_lost_update(tmp_path):
    setup(tmp_path / "c.db")
    assert run_two(tmp_path / "c.db", read_modify_write) == 11    # expected 12

def test_atomic_increment_keeps_both(tmp_path):
    setup(tmp_path / "c.db")
    assert run_two(tmp_path / "c.db", atomic_increment) == 12`,
      explanation:
        "threading.Barrier(2) holds each worker after its read until the other has read too. The read-modify-write version loses an increment every time (11 instead of 12). The atomic UPDATE value = value + 1 lets the database do the read and the write as one step, so both increments survive. The isolation_level=None connections run each statement in its own transaction, so the test is not relying on a long-held lock.",
    },

    // 2. CAS
    {
      type: "text",
      content:
        "2. Compare-and-swap. A conditional UPDATE is compare-and-swap in SQL: change the row only if it still has the value you expect, then check how many rows changed. The database evaluates the condition and applies the update atomically, so there is no gap for another worker to slip into. This is often simpler than any application-level lock.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading

def claim(path, job_id: int, worker: str) -> bool:
    db = sqlite3.connect(path, timeout=10)
    with db:
        claimed = db.execute(
            "UPDATE jobs SET status = 'processing', worker = ? "
            "WHERE id = ? AND status = 'pending'",           # compare ... and swap
            (worker, job_id),
        ).rowcount == 1
    db.close()
    return claimed

def test_exactly_one_of_20_workers_claims_the_job(tmp_path):
    path = tmp_path / "jobs.db"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE jobs (id INTEGER PRIMARY KEY, status TEXT, worker TEXT)")
        db.execute("INSERT INTO jobs VALUES (123, 'pending', NULL)")

    barrier, results = threading.Barrier(20), []
    def worker(name: str) -> None:
        barrier.wait()
        results.append(claim(path, 123, name))
    threads = [threading.Thread(target=worker, args=(f"w{i}",)) for i in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert results.count(True) == 1`,
      explanation:
        "Twenty threads released together by a barrier try to claim job 123. rowcount tells each worker whether its UPDATE matched, and exactly one sees 1. The same pattern guards the last unit of stock: UPDATE inventory SET quantity = quantity - 1 WHERE sku = ? AND quantity > 0.",
    },

    // 3. ABA
    {
      type: "text",
      content:
        "3. The ABA problem. Checking only the current value assumes nothing happened in between. If a job goes PENDING \u2192 PROCESSING \u2192 PENDING while worker 1 is paused, worker 1 sees PENDING again and proceeds on stale assumptions: maybe the job was retried with different inputs, or already partly done. Matching values do not mean matching histories. A version that only ever increases does.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

def claim_by_status(db, job_id: int) -> bool:
    with db:
        return db.execute("UPDATE jobs SET status = 'processing' "
                          "WHERE id = ? AND status = 'pending'", (job_id,)).rowcount == 1

def claim_by_version(db, job_id: int, expected_version: int) -> bool:
    with db:
        return db.execute("UPDATE jobs SET status = 'processing', version = version + 1 "
                          "WHERE id = ? AND status = 'pending' AND version = ?",
                          (job_id, expected_version)).rowcount == 1

def requeue(db, job_id: int) -> None:                  # worker 2: processing -> pending
    with db:
        db.execute("UPDATE jobs SET status = 'pending', version = version + 1 WHERE id = ?",
                   (job_id,))

def make_jobs():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE jobs (id INTEGER PRIMARY KEY, status TEXT, version INTEGER)")
    db.execute("INSERT INTO jobs VALUES (42, 'pending', 3)")
    return db

def test_status_alone_cannot_see_the_aba():
    db = make_jobs()
    seen_status = "pending"                            # worker 1 reads, then stalls
    claim_by_status(db, 42)                            # worker 2: pending -> processing
    requeue(db, 42)                                    # ... -> pending again
    assert seen_status == "pending"
    assert claim_by_status(db, 42) is True             # worker 1's stale claim succeeds

def test_version_rejects_the_stale_claim():
    db = make_jobs()
    seen_version = 3                                   # worker 1 reads version 3
    assert claim_by_version(db, 42, expected_version=3) is True   # worker 2 -> v4
    requeue(db, 42)                                    # back to pending at v5
    assert claim_by_version(db, 42, expected_version=seen_version) is False`,
      explanation:
        "The status-only claim succeeds for worker 1 even though the job was claimed and requeued while it waited. The version check rejects it, because every transition bumped the version from 3 to 5. Every state change must increment the version, including the requeue; a version that can go back is just another value.",
    },

    // 4. Write skew
    {
      type: "text",
      content:
        "4. Write skew. A rule: at least one of Alice and Bob must stay on call. Two transactions each check that the other person is on call, then each takes themselves off. They write different rows, so no version check fires and no write conflicts. Under snapshot isolation, including PostgreSQL's REPEATABLE READ, both commit and nobody is on call. Preventing lost updates does not protect a rule that spans several rows.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

class SerializationFailure(Exception):
    pass

class SnapshotDB:
    """A tiny model of snapshot isolation with first-committer-wins on write conflicts."""
    def __init__(self, rows: dict):
        self.rows, self.versions = dict(rows), {key: 0 for key in rows}

    def begin(self) -> "Transaction":
        return Transaction(self)

class Transaction:
    def __init__(self, db: SnapshotDB):
        self.db, self.snapshot = db, dict(db.rows)        # reads see this snapshot only
        self.read_versions, self.writes = dict(db.versions), {}

    def read(self, key):
        return self.writes.get(key, self.snapshot[key])

    def write(self, key, value) -> None:
        self.writes[key] = value

    def commit(self) -> None:
        for key in self.writes:                           # only WRITE-write conflicts checked
            if self.db.versions[key] != self.read_versions[key]:
                raise SerializationFailure(key)
        for key, value in self.writes.items():
            self.db.rows[key] = value
            self.db.versions[key] += 1

def go_off_call(tx: Transaction, doctor: str, materialize: bool = False) -> None:
    on_call = [d for d in ("alice", "bob") if tx.read(d) == "on_call"]
    if len(on_call) >= 2 and doctor in on_call:          # "someone else is still on call"
        tx.write(doctor, "off")
        if materialize:
            tx.write("shift", tx.read("shift") + 1)       # turn the shared read into a write

def test_write_skew_breaks_the_invariant():
    db = SnapshotDB({"alice": "on_call", "bob": "on_call", "shift": 0})
    t1, t2 = db.begin(), db.begin()
    go_off_call(t1, "alice")
    go_off_call(t2, "bob")
    t1.commit()
    t2.commit()                                           # different rows: no conflict seen
    assert [db.rows["alice"], db.rows["bob"]] == ["off", "off"]   # nobody on call

def test_materializing_the_conflict_makes_one_transaction_fail():
    db = SnapshotDB({"alice": "on_call", "bob": "on_call", "shift": 0})
    t1, t2 = db.begin(), db.begin()
    go_off_call(t1, "alice", materialize=True)
    go_off_call(t2, "bob", materialize=True)
    t1.commit()
    with pytest.raises(SerializationFailure):
        t2.commit()                                       # retry it: it will now see alice off
    assert db.rows["bob"] == "on_call"`,
      explanation:
        "SnapshotDB is a small model of snapshot isolation: each transaction reads its own snapshot and commit only checks for write-write conflicts, which is exactly the gap write skew uses. The second test shows one fix, materializing the conflict: both transactions also write a shared shift row, so the second commit fails and must retry, and on retry it sees Alice off call. The other fixes are SERIALIZABLE isolation (PostgreSQL then aborts one transaction with a serialization failure your code must retry), SELECT ... FOR UPDATE on every row the decision depends on, or a constraint the database can enforce.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "SERIALIZABLE turns write skew into a retryable error; it does not make it disappear. Code that runs at SERIALIZABLE must catch serialization failures (SQLSTATE 40001) and retry the whole transaction, including the reads.",
    },

    // 5. Check-then-insert
    {
      type: "text",
      content:
        "5. Check-then-insert races. if not repository.exists(event_id): repository.insert(event) is two steps with a gap between them, and twenty workers can all pass the check. A unique constraint closes the gap, because the database checks and inserts as one operation. Then decide what a duplicate means: the same payload is a harmless retry, but the same ID with different data is a client bug that should not be silently ignored.",
    },
    {
      type: "code",
      language: "python",
      code: `import json
import sqlite3
import threading

class PayloadConflict(Exception):
    pass

def record(path, event: dict) -> str:
    db = sqlite3.connect(path, timeout=10)
    payload = json.dumps(event, sort_keys=True)
    with db:
        inserted = db.execute(
            "INSERT INTO observations (event_id, payload) VALUES (?, ?) "
            "ON CONFLICT (event_id) DO NOTHING", (event["event_id"], payload)).rowcount
    if inserted:
        return "created"
    (stored,) = db.execute("SELECT payload FROM observations WHERE event_id = ?",
                           (event["event_id"],)).fetchone()
    if stored != payload:
        raise PayloadConflict(event["event_id"])   # same ID, different data: a client bug
    return "duplicate"

def test_20_concurrent_inserts_make_one_row(tmp_path):
    path = tmp_path / "obs.db"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE observations (event_id TEXT PRIMARY KEY, payload TEXT)")
    event = {"event_id": "event-123", "signal_db": -12}
    barrier, outcomes = threading.Barrier(20), []

    def worker() -> None:
        barrier.wait()
        outcomes.append(record(path, event))
    threads = [threading.Thread(target=worker) for _ in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert sorted(outcomes) == ["created"] + ["duplicate"] * 19
    try:
        record(path, {"event_id": "event-123", "signal_db": -3})
        raise AssertionError("a conflicting payload must be detected")
    except PayloadConflict:
        pass`,
      explanation:
        "INSERT ... ON CONFLICT (event_id) DO NOTHING turns the race into one creation and nineteen duplicates. The function then compares the stored payload with the new one and raises PayloadConflict when they differ, the same rule Duplicate Writes applied to idempotency keys.",
    },

    // 6. Overselling and compensation
    {
      type: "text",
      content:
        "6. The last item and the failed payment. Checkout is a saga: reserve stock, charge payment, confirm. When payment fails after the reservation, the compensation must release the stock. Recovery Is the Normal Path introduced sagas; the November 22 brief asks the harder question: what if the compensation itself fails? Then the order must stay recoverable. Write down what needs undoing before trying to undo it, make each undo idempotent, and let a recovery job retry until every step is done.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

class PaymentDeclined(Exception):
    pass

def open_orders():
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE orders (id TEXT PRIMARY KEY, state TEXT NOT NULL);
        CREATE TABLE compensations (order_id TEXT, step TEXT, attempts INT, done INT,
                                    PRIMARY KEY (order_id, step));
    """)
    return db

def fail_order(db, order_id: str, steps: list[str]) -> None:
    with db:   # durably record what must be undone BEFORE trying to undo it
        db.execute("INSERT INTO orders VALUES (?, 'compensating')", (order_id,))
        db.executemany("INSERT INTO compensations VALUES (?, ?, 0, 0)",
                       [(order_id, step) for step in steps])

def run_compensations(db, order_id: str, actions: dict) -> str:
    pending = db.execute("SELECT step FROM compensations WHERE order_id = ? AND done = 0",
                         (order_id,)).fetchall()
    for (step,) in pending:
        with db:
            db.execute("UPDATE compensations SET attempts = attempts + 1 "
                       "WHERE order_id = ? AND step = ?", (order_id, step))
        actions[step](order_id)                    # must be idempotent: it may run again
        with db:
            db.execute("UPDATE compensations SET done = 1 WHERE order_id = ? AND step = ?",
                       (order_id, step))
    with db:
        db.execute("UPDATE orders SET state = 'cancelled' WHERE id = ?", (order_id,))
    return "cancelled"

def test_a_failed_compensation_is_retried_until_done():
    db = open_orders()
    refunds, releases, flaky = [], [], {"fail": True}

    def release_inventory(order_id: str) -> None:
        if flaky["fail"]:
            raise ConnectionError("inventory service unavailable")
        if order_id not in releases:
            releases.append(order_id)

    actions = {"refund": refunds.append, "release": release_inventory}
    fail_order(db, "order-7", ["refund", "release"])
    try:
        run_compensations(db, "order-7", actions)    # the release fails this time
    except ConnectionError:
        pass
    assert db.execute("SELECT state FROM orders").fetchone() == ("compensating",)

    flaky["fail"] = False                            # later: a recovery job retries
    assert run_compensations(db, "order-7", actions) == "cancelled"
    assert refunds == ["order-7"] and releases == ["order-7"]       # each exactly once
    attempts = db.execute("SELECT step, attempts FROM compensations ORDER BY step").fetchall()
    assert attempts == [("refund", 1), ("release", 2)]`,
      explanation:
        "fail_order records both compensations durably in one transaction before any of them runs. The first attempt refunds but fails to release inventory, and the order stays in compensating instead of being forgotten. The retry skips the finished refund, releases the stock, and only then marks the order cancelled. The attempts column is the audit trail; the release action checks whether it already ran, because a crash between the action and the done flag would repeat it.",
    },

    // 7. asyncio.Lock and Event
    {
      type: "text",
      content:
        "7. asyncio.Lock and asyncio.Event. asyncio.Lock makes a critical section exclusive among coroutines that share the lock object, and waiters acquire it in arrival order. It protects nothing across processes, containers, or servers: two Uvicorn workers each have their own lock and their own idea of the stock. Shared stock needs the database's atomicity. asyncio.Event is different: it grants no exclusive access, it only signals that something happened, and it stays set until clear() is called.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

def test_lock_is_fifo_and_prevents_lost_updates():
    async def scenario():
        lock, order, counter = asyncio.Lock(), [], {"value": 0}

        async def increment(name: int) -> None:
            async with lock:
                order.append(name)
                current = counter["value"]
                await asyncio.sleep(0)           # a scheduling point inside the section
                counter["value"] = current + 1

        await asyncio.gather(*(increment(i) for i in range(100)))
        return order, counter["value"]

    order, value = asyncio.run(scenario())
    assert value == 100
    assert order == list(range(100))             # waiters acquire in arrival order

def test_event_stays_set_and_releases_every_waiter():
    async def scenario():
        ready, started = asyncio.Event(), []

        async def worker(name: str) -> None:
            await ready.wait()
            started.append(name)

        tasks = [asyncio.create_task(worker(f"w{i}")) for i in range(3)]
        await asyncio.sleep(0.01)
        assert started == []                     # nobody proceeds before set()
        ready.set()
        await asyncio.gather(*tasks)
        await ready.wait()                       # still set: returns immediately
        return started

    assert sorted(asyncio.run(scenario())) == ["w0", "w1", "w2"]`,
      explanation:
        "The lock test records the order in which 100 coroutines enter: 0 to 99, first come first served, and the counter reaches 100 despite the await inside the critical section. Remove the lock and the await lets every coroutine read the same value. The event test checks that no worker starts before set(), that all three start after it, and that a later wait() returns immediately because the event is still set. An event is not a queue of notifications.",
    },

    // 8. gather and suppress
    {
      type: "text",
      content:
        "8. gather() exceptions and contextlib.suppress(). When one awaitable in asyncio.gather() raises, gather re-raises that exception to you, but the others keep running and their side effects still happen. return_exceptions=True collects every outcome instead. contextlib.suppress() is for one narrow, expected exception, such as the CancelledError you caused by cancelling a task.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import suppress

import pytest

def test_default_gather_does_not_cancel_the_others():
    async def scenario():
        effects = []

        async def fails_fast():
            raise ValueError("bad item")

        async def charges_later():
            await asyncio.sleep(0.05)
            effects.append("charged")            # still happens after the error

        with pytest.raises(ValueError):
            await asyncio.gather(fails_fast(), charges_later())
        await asyncio.sleep(0.1)
        return effects

    assert asyncio.run(scenario()) == ["charged"]

def test_return_exceptions_collects_every_outcome():
    async def scenario():
        async def ok():
            return "ok"

        async def bad():
            raise TimeoutError("slow")

        return await asyncio.gather(ok(), bad(), return_exceptions=True)

    results = asyncio.run(scenario())
    assert results[0] == "ok" and isinstance(results[1], TimeoutError)

async def stop_worker(task: asyncio.Task) -> None:
    task.cancel()
    with suppress(asyncio.CancelledError):       # the cancellation we asked for
        await task

def test_suppress_only_the_expected_cancellation():
    async def scenario():
        task = asyncio.create_task(asyncio.sleep(10))
        await stop_worker(task)
        return task.cancelled()

    assert asyncio.run(scenario()) is True`,
      explanation:
        "The first test shows the trap: the charge happens 50 ms after the ValueError reached the caller. If the other operations must stop when one fails, use a TaskGroup (TaskGroup: The Posse Stays Together), which cancels its remaining children. stop_worker suppresses only CancelledError from a task it cancelled itself. Never wrap payment, inventory, or database work in suppress(Exception): it turns a failed charge into a silent success.",
    },

    // 9. replace
    {
      type: "text",
      content:
        "9. dataclasses.replace(). With frozen dataclasses, replace() builds a new instance with some fields changed and leaves the original alone, which makes state transitions explicit: the old version still exists for comparison. It is a shallow copy, though.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field, replace

@dataclass(frozen=True)
class Observation:
    id: int
    signal_db: float
    version: int
    tags: list[str] = field(default_factory=list)

def test_replace_returns_a_new_object():
    original = Observation(id=42, signal_db=-15, version=1)
    updated = replace(original, signal_db=-12, version=2)
    assert (original.signal_db, original.version) == (-15, 1)
    assert (updated.signal_db, updated.version) == (-12, 2)

def test_replace_is_shallow():
    original = Observation(id=42, signal_db=-15, version=1, tags=["hf"])
    updated = replace(original, version=2)
    updated.tags.append("contest")                 # the list is shared
    assert original.tags == ["hf", "contest"]`,
      explanation:
        "The second test is the trap: the new object shares the original's tags list, so appending through one changes both. frozen=True stops you rebinding fields, not mutating the objects they point to. Use tuples or frozensets for collections inside frozen state.",
    },

    // 10. Test tools
    {
      type: "text",
      content:
        "10. Fixture factories and fault matrices. A fixture factory returns a function that builds test objects, so each test states only the fields it cares about. A parametrized fault matrix runs one behavior contract against many failures. Both keep the concurrency tests above readable. functools.partial (Correct at the Boundary) is the same idea for production code: a generic function with some arguments fixed.",
    },
    {
      type: "code",
      language: "python",
      code: `import itertools

import pytest

@pytest.fixture
def make_observation():
    ids = itertools.count(1)

    def factory(**overrides) -> dict:
        observation = {
            "event_id": f"event-{next(ids)}",       # unique unless a test says otherwise
            "signal_db": -12,
            "frequency_mhz": 14.074,
            "tags": [],                             # a new list every call
        }
        observation.update(overrides)
        return observation

    return factory

def test_each_test_states_only_what_matters(make_observation):
    invalid = make_observation(frequency_mhz=-5)
    assert invalid["frequency_mhz"] == -5 and invalid["signal_db"] == -12

def test_calls_are_independent(make_observation):
    a, b = make_observation(), make_observation()
    a["tags"].append("contest")
    assert a["event_id"] != b["event_id"] and b["tags"] == []`,
      explanation:
        "Each call gets a new event ID from a counter and a new tags list, so two observations never share state. The ID counter lives inside the fixture, so each test starts again from event-1.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

def fetch_with_fallback(client) -> dict:
    try:
        return client.fetch()
    except (TimeoutError, ConnectionError):
        return {"status": "unavailable"}

class FakeClient:
    def __init__(self, failure: BaseException):
        self.failure = failure

    def fetch(self) -> dict:
        raise self.failure

@pytest.mark.parametrize("failure", [
    TimeoutError("request timed out"),
    ConnectionError("connection refused"),
    ConnectionResetError("reset by peer"),          # a ConnectionError subclass
])
def test_infrastructure_failures_degrade(failure):
    assert fetch_with_fallback(FakeClient(failure)) == {"status": "unavailable"}

@pytest.mark.parametrize("bug", [KeyError("kp_index"), TypeError("NoneType"), AttributeError("x")])
def test_programming_errors_are_not_swallowed(bug):
    with pytest.raises(type(bug)):
        fetch_with_fallback(FakeClient(bug))`,
      explanation:
        "The first matrix checks that infrastructure failures degrade, including a ConnectionError subclass. The second checks that bugs (KeyError, TypeError, AttributeError) are not swallowed by the fallback. A broad except Exception would pass the first matrix and fail the second, which is the point of having both.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: The Last Item Problem, a graded challenge in the Proving Grounds. Implement reserve() and release() for an inventory service on SQLite. Tests: 20 concurrent buyers and one unit of stock give exactly one reservation and stock 0; with no stock every request is rejected and leaves no reservation; a retry with the same idempotency key reports success without taking a second unit; a database failure partway through a reservation rolls the stock change back; and release() returns the unit exactly once. One hidden test runs retries and releases concurrently.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): give reservations a RESERVED \u2192 CONFIRMED \u2192 RELEASED state machine. Allow CONFIRMED only from RESERVED, reject every other transition, and enforce it with a conditional UPDATE so it holds across processes.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Two API requests update the same record at the same time. How do you stop one from silently overwriting the other? Use optimistic concurrency: each update carries the version the client read, and the database checks it atomically in the UPDATE. If no row changed, tell a missing record (404) from a conflict (409, or 412 Precondition Failed when the client sent an ETag in If-Match). Follow-up from November 1: you use optimistic locking, but users still report invalid combinations across several records. Check whether the rule spans multiple rows; that is write skew, which per-record versions cannot see. Reproduce it with controlled concurrent transactions, check the isolation level, and choose serializable transactions with retries, explicit row locks, or a database constraint. Then keep the reproduction as a regression test.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Reading valid data does not mean it is still valid when you write, and correctness depends on the whole operation, not just the row being updated. Protect the interval between observation and action, for every row the decision depends on.",
    },
  ],
  simulationId: "sim-last-item-01",
  quizId: "quiz-last-item-01",
  codingChallengeId: "challenge-last-item",
  tags: [
    "concurrency",
    "transactions",
    "isolation",
    "idempotency",
    "sagas",
    "asyncio",
    "pytest",
  ],
  published: true,
  version: 1,
});
