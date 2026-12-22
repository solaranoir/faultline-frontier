import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 19. Issue #45. */
export const snapshotSmugglerLesson = LessonSchema.parse({
  id: "lesson-snapshot-smuggler-01",
  slug: "snapshot-smuggler",
  title: "The Snapshot Smuggler: CDC Handoffs, Optimistic Writes, and Reference Models",
  summary:
    "A change-data-capture pipeline starts from a snapshot and then follows the stream, and the handoff between them is where updates are lost or rewound. Subscribe before the snapshot, guard every write by version, keep deletes as tombstones, retry conflicting writes, and check the whole thing against a reference model. Plus to_thread for blocking clients, ParamSpec decorators, and default_factory.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  learningObjectives: [
    "Explain how a snapshot-to-stream handoff loses or rewinds a change, and order it safely",
    "Apply snapshot rows and stream events through the same version guard, with tombstones for deletes",
    "Use a conditional write so two writers who read the same version cannot both succeed",
    "Compare a service with a reference model over random sequences of operations",
    "Offload a blocking client with asyncio.to_thread, knowing cancellation does not stop it",
    "Keep decorator signatures with ParamSpec and per-instance containers with default_factory",
  ],
  prerequisites: [
    "The Out-of-Order Outpost: Version Guards, Redelivery, and Reorder Buffers",
    "Two Clerks, One Ledger: Optimistic Concurrency Control",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost is moving its account balances to a new read model. The migration copies a snapshot of the database, then follows the change stream, and the dashboards all show green. A week later, finance finds accounts whose balances went backwards. A change made while the snapshot was running was smuggled past it, then quietly overwritten by the older snapshot row. Today: making the handoff, the writes, and the tests strong enough to catch that.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "This builds on The Out-of-Order Outpost, which introduced the rule that only a strictly newer version may update a record. Here the same rule covers a snapshot as well as a stream.",
    },

    // 1. CDC handoff
    {
      type: "text",
      content:
        "1. The snapshot-to-stream handoff. A CDC pipeline usually copies existing rows first, then applies the change log. Reading a large table takes time, and the source keeps changing. If the consumer subscribes after the snapshot finishes, changes made during the snapshot are lost. If it subscribes first but loads the snapshot by blind copy, an older snapshot row overwrites a newer stream event. Subscribe before the snapshot starts, and apply both through the same version guard, so the order they arrive in no longer matters.",
    },
    {
      type: "code",
      language: "python",
      code: `class Source:
    """A table plus its change log, the way a CDC connector sees a database."""

    def __init__(self):
        self.rows = {"A": (4, 100), "B": (2, 50)}  # id -> (version, balance)
        self.log = []
        self.subscribers = []

    def update(self, key, balance):
        version = self.rows[key][0] + 1
        self.rows[key] = (version, balance)
        for deliver in self.subscribers:
            deliver((key, version, balance))

    def snapshot(self, during=None):
        result = {}
        for key in list(self.rows):
            result[key] = self.rows[key]
            if during and key == "A":
                during()  # a write lands while the snapshot is still reading
        return result


def guarded(projection, key, version, balance):
    if key not in projection or version > projection[key][0]:
        projection[key] = (version, balance)


def test_subscribing_after_the_snapshot_loses_a_change():
    source = Source()
    projection = dict(source.snapshot(during=lambda: source.update("A", 120)))
    source.subscribers.append(lambda e: guarded(projection, *e))  # too late
    assert projection["A"] == (4, 100) and source.rows["A"] == (5, 120)


def test_subscribe_first_and_guard_every_write():
    source = Source()
    projection = {}
    source.subscribers.append(lambda e: guarded(projection, *e))  # stream applied immediately
    snapshot = source.snapshot(during=lambda: source.update("A", 120))
    for key, (version, balance) in snapshot.items():
        guarded(projection, key, version, balance)  # A v4 arrives after A v5: refused
    assert projection == source.rows


def test_an_unguarded_snapshot_load_overwrites_newer_stream_data():
    source = Source()
    projection = {}
    source.subscribers.append(lambda e: guarded(projection, *e))
    snapshot = source.snapshot(during=lambda: source.update("A", 120))
    projection.update(snapshot)  # blind copy
    assert projection["A"] == (4, 100)  # the update made during the snapshot is gone`,
      explanation:
        "The write to A happens while the snapshot is reading. Subscribing late misses it. Subscribing first and guarding every write ends equal to the source. Subscribing first but copying the snapshot blindly rewinds A to version 4. Real connectors (Debezium, for example) record a log position with the snapshot for the same reason; a version guard also covers the events exactly at the boundary.",
    },

    // 2. Optimistic concurrency
    {
      type: "text",
      content:
        "2. Optimistic concurrency. Two requests read account A at version 7, each computes a new balance, and each writes. Without a guard the second write silently erases the first. With WHERE version = 7, the database lets exactly one succeed; the other changes zero rows, and must re-read and recompute rather than give up or overwrite.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def test_two_writers_read_version_7_and_one_wins():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.execute("CREATE TABLE accounts (id TEXT PRIMARY KEY, balance INT, version INT)")
    db.execute("INSERT INTO accounts VALUES ('A', 100, 7)")

    first = db.execute("SELECT balance, version FROM accounts WHERE id = 'A'").fetchone()
    second = db.execute("SELECT balance, version FROM accounts WHERE id = 'A'").fetchone()
    assert first == second == (100, 7)  # both computed from the same read

    def write(balance, read_version):
        return db.execute(
            "UPDATE accounts SET balance = ?, version = version + 1 WHERE id = 'A' AND version = ?",
            (balance, read_version),
        ).rowcount

    assert write(first[0] + 20, first[1]) == 1  # deposit 20: succeeds, now version 8
    assert write(second[0] - 30, second[1]) == 0  # withdraw 30: conflict, nothing written
    assert db.execute("SELECT balance, version FROM accounts").fetchone() == (120, 8)
    # the loser re-reads version 8 and recomputes: 120 - 30, not 100 - 30`,
      explanation:
        "rowcount is the conflict signal: 1 for the winner, 0 for the loser. The stored version becomes 8, and the loser's retry starts from 120. Two Clerks, One Ledger covered the API side of this (409 Conflict, ETags and If-Match); the graded challenge below makes you write the retry loop.",
    },

    // 3. Model-based testing
    {
      type: "text",
      content:
        "3. Model-based testing. Unit tests check the cases you thought of. A reference model checks the ones you did not: write a plain, obviously correct implementation of the rules, generate random sequences of create, update, retry, and delete, run them against both, and compare the durable state. Writing the model also forces decisions a spec often skips, such as whether an id that was deleted before it was ever created can be created later. Here deleting a missing account does nothing.",
    },
    {
      type: "code",
      language: "python",
      code: `import random
import sqlite3


class AccountService:
    """The system under test: SQLite, idempotency keys, soft deletes."""

    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("CREATE TABLE accounts (id TEXT PRIMARY KEY, balance INT, deleted INT)")
        self.db.execute("CREATE TABLE seen (key TEXT PRIMARY KEY)")

    check_keys = True

    def handle(self, key, op, account, amount=0):
        seen = self.db.execute("SELECT 1 FROM seen WHERE key = ?", (key,)).fetchone()
        if seen and self.check_keys:
            return  # a retry of a request already applied
        self.db.execute("INSERT OR IGNORE INTO seen VALUES (?)", (key,))
        if op == "create":
            self.db.execute("INSERT OR IGNORE INTO accounts VALUES (?, 0, 0)", (account,))
        elif op == "update":
            self.db.execute(
                "UPDATE accounts SET balance = balance + ? WHERE id = ? AND deleted = 0",
                (amount, account),
            )
        elif op == "delete":
            self.db.execute("UPDATE accounts SET deleted = 1 WHERE id = ?", (account,))

    def durable_state(self):
        rows = self.db.execute("SELECT id, balance FROM accounts WHERE deleted = 0")
        return dict(rows.fetchall())


class Model:
    """The reference: a plain dict that is obviously right."""

    def __init__(self):
        self.accounts, self.deleted, self.seen = {}, set(), set()

    def handle(self, key, op, account, amount=0):
        if key in self.seen:
            return
        self.seen.add(key)
        if op == "create" and account not in self.accounts and account not in self.deleted:
            self.accounts[account] = 0
        elif op == "update" and account in self.accounts:
            self.accounts[account] += amount
        elif op == "delete" and account in self.accounts:
            self.deleted.add(account)  # deleted ids are never reused
            del self.accounts[account]


def random_requests(rng, count):
    requests = []
    for i in range(count):
        if requests and rng.random() < 0.2:
            requests.append(rng.choice(requests))  # retry: same key, same request
            continue
        op = rng.choice(["create", "create", "update", "update", "update", "delete"])
        requests.append((f"k{i}", op, rng.choice("ABC"), rng.randint(-20, 50)))
    return requests


def first_mismatch(make_service, seeds=200):
    for seed in range(seeds):
        rng = random.Random(seed)
        service, model = make_service(), Model()
        for request in random_requests(rng, 30):
            service.handle(*request)
            model.handle(*request)
        if service.durable_state() != model.accounts:
            return seed
    return None


class ForgetsRetries(AccountService):
    check_keys = False  # a regression: retries are applied again


def test_service_matches_the_model_for_random_sequences():
    assert first_mismatch(AccountService) is None


def test_the_model_catches_a_retry_regression():
    assert first_mismatch(ForgetsRetries) is not None`,
      explanation:
        "Two hundred random sequences of 30 requests each, with about one in five a retry of an earlier request. The real service and the model agree. A service that forgets to check retry keys diverges within a few seeds. Hypothesis can generate and shrink these sequences for you; The Last Item Problem used it for stateful tests.",
    },

    // 4. to_thread
    {
      type: "text",
      content:
        "4. asyncio.to_thread() for blocking integrations. A synchronous client called inside a coroutine stops the whole event loop until it returns. to_thread runs it in a worker thread and awaits the result, so other coroutines keep running. Cancelling the await only stops the waiting; the thread cannot be interrupted, and the call finishes anyway.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import contextlib
import threading
import time


def legacy_lookup(done: threading.Event) -> str:
    time.sleep(0.2)  # a blocking client, such as requests.get
    done.set()
    return "legacy-data"


async def heartbeat(ticks: list[float], stop: asyncio.Event) -> None:
    while not stop.is_set():
        ticks.append(time.monotonic())
        await asyncio.sleep(0.01)


async def run(blocking_call):
    ticks, stop = [], asyncio.Event()
    beat = asyncio.create_task(heartbeat(ticks, stop))
    await asyncio.sleep(0)
    result = await blocking_call()
    stop.set()
    await beat
    return result, len(ticks)


def test_a_direct_call_freezes_the_event_loop():
    async def direct():
        return legacy_lookup(threading.Event())

    result, ticks = asyncio.run(run(direct))
    assert result == "legacy-data" and ticks <= 2  # nothing else ran for 200 ms


def test_to_thread_keeps_the_loop_responsive():
    async def offloaded():
        return await asyncio.to_thread(legacy_lookup, threading.Event())

    result, ticks = asyncio.run(run(offloaded))
    assert result == "legacy-data" and ticks >= 10


def test_cancelling_the_await_does_not_stop_the_thread():
    done = threading.Event()

    async def scenario():
        task = asyncio.create_task(asyncio.to_thread(legacy_lookup, done))
        await asyncio.sleep(0.05)
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        return done.is_set()

    assert asyncio.run(scenario()) is False  # we stopped waiting...
    assert done.wait(1)  # ...but the blocking call ran to the end anyway`,
      explanation:
        "Called directly, the 200 ms lookup lets the heartbeat tick at most twice. Through to_thread it ticks about twenty times. In the last test the task is cancelled after 50 ms, and the blocking call still completes, so give legacy clients their own timeouts and keep their work idempotent.",
    },

    // 5. ParamSpec
    {
      type: "text",
      content:
        "5. typing.ParamSpec keeps a decorator honest. A decorator typed with Callable[..., Any] erases the wrapped function's parameters, so a type checker stops catching bad calls. Callable[P, R] carries them through.",
    },
    {
      type: "code",
      language: "python",
      code: `import inspect
from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")
CALLS: list[str] = []


def traced(fn: Callable[P, R]) -> Callable[P, R]:
    @wraps(fn)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        CALLS.append(fn.__name__)
        return fn(*args, **kwargs)

    return wrapper


@traced
def transfer(source: str, target: str, amount: int, *, memo: str = "") -> bool:
    return amount > 0


def test_the_decorated_function_keeps_its_signature():
    assert transfer("A", "B", 20, memo="rent") is True
    assert CALLS == ["transfer"]
    assert transfer.__name__ == "transfer"
    assert str(inspect.signature(transfer)) == (
        "(source: str, target: str, amount: int, *, memo: str = '') -> bool"
    )
    # With mypy or pyright, transfer("A", "B", "20") is now a type error;
    # with Callable[..., Any] in the decorator, it would pass unnoticed.`,
      explanation:
        "At runtime, functools.wraps copies the name and signature. The type-level check is the point: with this decorator, mypy reports transfer(\"A\", \"B\", \"20\") as an incompatible argument type. Recovery Is the Normal Path introduced ParamSpec; this is the version to use for tracing and validation decorators.",
    },

    // 6. default_factory
    {
      type: "text",
      content:
        "6. dataclasses.field(default_factory=...). A mutable default is created once and shared. A plain class attribute list leaks between every instance; a dataclass refuses the mistake outright, and default_factory builds a fresh container for each object.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field

import pytest


class SharedResult:
    processed: list[str] = []  # one list, shared by every instance

    def record(self, event_id):
        self.processed.append(event_id)


@dataclass
class BatchResult:
    processed: list[str] = field(default_factory=list)
    failed: dict[str, str] = field(default_factory=dict)


def test_a_class_level_list_leaks_between_workers():
    a, b = SharedResult(), SharedResult()
    a.record("event-1")
    assert b.processed == ["event-1"]
    SharedResult.processed.clear()


def test_default_factory_gives_each_result_its_own_containers():
    a, b = BatchResult(), BatchResult()
    a.processed.append("event-1")
    a.failed["event-2"] = "invalid payload"
    assert b.processed == [] and b.failed == {}


def test_dataclasses_refuse_a_mutable_default():
    with pytest.raises(ValueError, match="mutable default"):

        @dataclass
        class Broken:
            processed: list = []  # noqa: RUF008`,
      explanation:
        "The first test shows the leak: b sees a's event. The dataclass gets its own list and dict per instance, and the third test shows that a list default raises ValueError at class definition time.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Snapshot Smuggler, a graded challenge in the Proving Grounds. Implement a Projection over a store that only offers get, a conditional put_if_version, and items. Public tests: the brief's snapshot and events end at A v5 and B v3; stream events applied before the snapshot are not rewound by it; deletes are tombstones that older upserts cannot undo; twelve shuffled deliveries, with redeliveries and the snapshot landing at a random point, all match a reference model; and a conflicting write is re-read and decided again rather than treated as stale or ignored. A hidden test runs six stream threads and a snapshot loader at once.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): move the projection to SQLite, implement put_if_version as UPDATE ... WHERE version = ?, and replace the shuffled test with a Hypothesis stateful test against expected_state.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: You are migrating data to a new service using a snapshot plus CDC. How do you make sure nothing is lost or rolled back? Start consuming the change log before the snapshot begins, and apply snapshot rows and change events through the same rule: write only if the version is strictly newer, using a conditional write so concurrent writers cannot both win, and keep deletes as tombstones so a late update cannot resurrect a record. Then prove it: update records while the snapshot runs, include events exactly at the boundary, shuffle and duplicate the stream, and compare the projection with the source or a reference model.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Reliable event processing is not just about delivering every event. It is about ensuring that replay, concurrency, and recovery produce the correct final state.",
    },
  ],
  simulationId: "sim-snapshot-smuggler-01",
  quizId: "quiz-snapshot-smuggler-01",
  codingChallengeId: "challenge-snapshot-smuggler",
  tags: [
    "cdc",
    "consistency",
    "concurrency",
    "testing",
    "asyncio",
    "typing",
  ],
  published: true,
  version: 1,
});
