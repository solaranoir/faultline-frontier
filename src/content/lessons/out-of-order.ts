import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 15. Issue #41. */
export const outOfOrderLesson = LessonSchema.parse({
  id: "lesson-out-of-order-01",
  slug: "out-of-order",
  title: "The Out-of-Order Outpost: Version Guards, Redelivery, and Reorder Buffers",
  summary:
    "Messages arrive in a different order from the events they describe. Guard every update with a version check the database enforces, record each message ID in the same transaction as its effect, buffer with heapq when order matters, cache only what is keyed by version, and hold fakes to the same contract as the real store.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  learningObjectives: [
    "Show how processing in arrival order lets an older event overwrite newer state",
    "Apply only newer versions with a single conditional update, not a read and then a write",
    "Store the processed message ID in the same transaction as the business change",
    "Use heapq to release buffered events in order, and explain what a buffer cannot fix",
    "Cache with lru_cache only when the key includes a version",
    "Run one contract test against an in-memory fake and a real store behind a Protocol",
  ],
  prerequisites: [
    "Atomicity Has Boundaries: Isolation, Outboxes, and Replay Safety",
    "A Controlled Outcome for Every Message: Rebalancing, Poison Messages, and Load Shedding",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost tracks account status from a stream of events. Two partitions and a retry put the events for account A on the wire as version 3, then 1, then 2. A consumer that trusts arrival order ends the morning with A approved instead of active, and nothing ever raised an error. Today: keeping per-entity state correct whatever order the messages arrive in.",
    },

    // 1. Version guards
    {
      type: "text",
      content:
        "1. Arrival order is not event order. Retries, partitions, and parallel consumers all reorder messages. If every event carries a version that only increases for its entity, the rule is simple: apply an event only if its version is newer than the stored one. The check and the write must be one atomic step, a conditional update in the database, because two consumers that each read version 2 and then write will race.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

EVENTS = [("A", 3, "active"), ("A", 1, "pending"), ("A", 2, "approved")]  # arrival order


def naive_apply(state, entity, version, status):
    state[entity] = {"version": version, "status": status}  # last arrival wins


def guarded_apply(db, entity, version, status):
    cursor = db.execute(
        "INSERT INTO entities VALUES (?, ?, ?) ON CONFLICT (entity) DO UPDATE "
        "SET version = excluded.version, status = excluded.status "
        "WHERE excluded.version > entities.version",  # the check and the write are one statement
        (entity, version, status),
    )
    return cursor.rowcount == 1


def test_arrival_order_overwrites_newer_state():
    state = {}
    for event in EVENTS:
        naive_apply(state, *event)
    assert state["A"] == {"version": 2, "status": "approved"}  # version 3 was lost


def test_conditional_update_keeps_the_newest_version():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE entities (entity TEXT PRIMARY KEY, version INT, status TEXT)")
    applied = [guarded_apply(db, *event) for event in EVENTS]
    assert applied == [True, False, False]
    assert db.execute("SELECT version, status FROM entities").fetchone() == (3, "active")`,
      explanation:
        "Arrival order loses version 3. The conditional upsert applies version 3 and refuses 1 and 2, and rowcount tells the caller which happened. With PostgreSQL the same idea is UPDATE ... WHERE version < %s, or INSERT ... ON CONFLICT DO UPDATE ... WHERE. Equal versions are not newer: a redelivered event must not apply twice.",
    },

    // 2. Crash before the ack
    {
      type: "text",
      content:
        "2. A consumer can commit and then crash before acknowledging the message, and the broker will deliver it again. A version guard makes some updates naturally safe to repeat, but a credit or a counter is not. Record the message ID in the same transaction as the business change, and check it first. If the transaction rolls back, both disappear and redelivery processes the message normally; if it commits, redelivery is recognized.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest


class ConsumerCrashed(Exception):
    pass


def make_db():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.execute("CREATE TABLE balances (account TEXT PRIMARY KEY, amount INT)")
    db.execute("CREATE TABLE processed (message_id TEXT PRIMARY KEY)")
    db.execute("INSERT INTO balances VALUES ('ada', 0)")
    return db


def consume(db, message, crash_before_ack=False):
    db.execute("BEGIN IMMEDIATE")
    seen = db.execute("SELECT 1 FROM processed WHERE message_id = ?", (message["id"],))
    if seen.fetchone():
        db.execute("ROLLBACK")
        return "duplicate"
    db.execute(
        "UPDATE balances SET amount = amount + ? WHERE account = 'ada'", (message["amount"],)
    )
    db.execute("INSERT INTO processed VALUES (?)", (message["id"],))  # same transaction
    db.execute("COMMIT")
    if crash_before_ack:
        raise ConsumerCrashed  # committed, but the broker never hears back
    return "applied"


def test_redelivery_after_a_crash_does_not_repeat_the_credit():
    db = make_db()
    deposit = {"id": "m-17", "amount": 50}
    with pytest.raises(ConsumerCrashed):
        consume(db, deposit, crash_before_ack=True)
    # the broker never got the ack, so it redelivers after the visibility timeout
    assert consume(db, deposit) == "duplicate"
    assert db.execute("SELECT amount FROM balances").fetchone() == (50,)`,
      explanation:
        "The deposit commits with its message ID, then the consumer crashes before the ack. The redelivery finds m-17 in processed and changes nothing, so the balance is 50, not 100. Recording the ID after the commit, or in its own transaction first, reopens the gap: the challenge tests both.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Poison messages: malformed JSON can never succeed, so retrying it only blocks the queue. Quarantine it (with its original body and a reason) and move on, while transient failures such as a database timeout propagate so the broker retries them. A Controlled Outcome for Every Message and The Overloaded Outpost cover dead-letter policy and except* routing in depth.",
    },

    // 3. heapq
    {
      type: "text",
      content:
        "3. heapq keeps the smallest item at the front. When a consumer must process events strictly in sequence (a ledger, a replicated log), a min-heap buffer holds early arrivals and releases them once the gap fills. The same structure schedules retries by due time. But a buffer only reorders what it has received: if event 2 never comes, everything behind it waits, so the design also needs a timeout and a way to fetch or skip the missing event.",
    },
    {
      type: "code",
      language: "python",
      code: `import heapq


class ReorderBuffer:
    """Releases events in sequence order, holding any that arrive early."""

    def __init__(self):
        self.next_seq, self.heap = 1, []

    def receive(self, seq, event):
        heapq.heappush(self.heap, (seq, event))
        released = []
        while self.heap and self.heap[0][0] == self.next_seq:
            released.append(heapq.heappop(self.heap)[1])
            self.next_seq += 1
        return released


def test_events_come_out_in_order():
    buffer = ReorderBuffer()
    assert buffer.receive(3, "c") == []
    assert buffer.receive(1, "a") == ["a"]
    assert buffer.receive(2, "b") == ["b", "c"]


def test_a_buffer_cannot_recover_an_event_that_never_arrived():
    buffer = ReorderBuffer()
    for seq in (1, 3, 4, 5):
        buffer.receive(seq, f"event-{seq}")
    assert buffer.next_seq == 2 and len(buffer.heap) == 3  # stuck behind the gap at 2


def test_retries_scheduled_by_due_time():
    retries = []
    heapq.heappush(retries, (4.0, "order-9"))
    heapq.heappush(retries, (1.5, "order-2"))
    heapq.heappush(retries, (2.0, "order-5"))
    now, due = 2.0, []
    while retries and retries[0][0] <= now:
        due.append(heapq.heappop(retries)[1])
    assert due == ["order-2", "order-5"] and retries == [(4.0, "order-9")]`,
      explanation:
        "heappush and heappop are O(log n), and heap[0] is always the smallest. The second test is the important one: with 1, 3, 4, and 5 received, the buffer releases 1 and then stalls. For per-entity latest state, a version guard is simpler than a buffer, because it never waits.",
    },

    // 4. lru_cache
    {
      type: "text",
      content:
        "4. functools.lru_cache memoizes by argument. That is safe when the arguments identify an answer that never changes, such as a policy by its version number, and dangerous when the answer can change behind the same key.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import lru_cache

LOADS = []
POLICIES = {1: {"max_retries": 3}, 2: {"max_retries": 5}}


@lru_cache(maxsize=128)
def get_policy(policy_version: int):
    LOADS.append(policy_version)
    return POLICIES[policy_version]  # a given version never changes


def test_same_version_is_loaded_once():
    get_policy.cache_clear()
    LOADS.clear()
    assert get_policy(1) == get_policy(1) == {"max_retries": 3}
    assert get_policy(2) == {"max_retries": 5}  # a new version is a new key
    assert LOADS == [1, 2]
    assert get_policy.cache_info().hits == 1


ACCOUNTS = {"ada": "active"}


@lru_cache(maxsize=128)
def get_status(account: str):
    return ACCOUNTS[account]  # mutable state: no version in the key


def test_caching_mutable_state_serves_stale_answers():
    get_status.cache_clear()
    assert get_status("ada") == "active"
    ACCOUNTS["ada"] = "suspended"
    assert get_status("ada") == "active"  # stale until someone calls cache_clear()`,
      explanation:
        "Version 1 is loaded once and served from the cache after that; version 2 is a new key and loads fresh. get_status caches mutable state with no version in the key, so it keeps answering active after the account is suspended. Put the version in the key, or do not cache it.",
    },

    // 5. Protocol contract tests
    {
      type: "text",
      content:
        "5. A typing.Protocol lets an in-memory fake and a real store share an interface without inheritance, so the code under test accepts either. The type checker confirms the method signatures; it says nothing about behavior. Write the behavior down as a contract test and run it against every implementation, so a fake that drifts from the real store fails a test instead of hiding a bug.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
import sqlite3
from typing import Protocol


class EventStore(Protocol):
    async def save(self, event_id: str, payload: dict) -> bool: ...
    async def load(self, event_id: str) -> dict | None: ...


class InMemoryStore:
    def __init__(self):
        self.events = {}

    async def save(self, event_id, payload):
        if event_id in self.events:
            return False  # first write wins
        self.events[event_id] = dict(payload)
        return True

    async def load(self, event_id):
        return self.events.get(event_id)


class SqliteStore:
    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("CREATE TABLE events (id TEXT PRIMARY KEY, status TEXT)")

    async def save(self, event_id, payload):
        cursor = self.db.execute(
            "INSERT OR IGNORE INTO events VALUES (?, ?)", (event_id, payload["status"])
        )
        return cursor.rowcount == 1

    async def load(self, event_id):
        row = self.db.execute("SELECT status FROM events WHERE id = ?", (event_id,)).fetchone()
        return {"status": row[0]} if row else None


class OverwritingFake(InMemoryStore):
    async def save(self, event_id, payload):
        self.events[event_id] = dict(payload)  # a fake that drifted from the real store
        return True


def contract_problems(store: EventStore) -> list[str]:
    async def check():
        problems = []
        if not await store.save("e1", {"status": "active"}):
            problems.append("first save was refused")
        if await store.save("e1", {"status": "pending"}):
            problems.append("duplicate save reported success")
        if await store.load("e1") != {"status": "active"}:
            problems.append("duplicate save overwrote the first payload")
        if await store.load("missing") is not None:
            problems.append("missing event did not load as None")
        return problems

    return asyncio.run(check())


def test_the_fake_and_the_real_store_meet_the_same_contract():
    assert contract_problems(InMemoryStore()) == []
    assert contract_problems(SqliteStore()) == []


def test_the_contract_catches_a_drifting_fake():
    assert contract_problems(OverwritingFake()) == [
        "duplicate save reported success",
        "duplicate save overwrote the first payload",
    ]`,
      explanation:
        "The in-memory and SQLite stores both keep the first payload for a repeated event ID. OverwritingFake has the same methods and passes the type checker, but the contract catches that it overwrites. In a real project, parametrize the contract test over the fake and a PostgreSQL store started in a container.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Out-of-Order Outpost, a graded challenge in the Proving Grounds. Implement Projection.handle(message) and state() over SQLite. Public tests: the brief's five events end at A v3 active and B v2 active; a redelivered message, applied or stale, is reported as a duplicate and changes nothing; a database failure while recording either the change or the message ID leaves nothing behind, so redelivery applies it; malformed bodies are quarantined with their original text and a reason; and an equal version is stale while other entities keep their own histories. A hidden test runs 55 deliveries, with redeliveries, across eight threads.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): add a ReorderBuffer in front of a ledger consumer that needs strict sequence order, give it a timeout for gaps, and test what it does when event 2 never arrives.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Your consumer keeps the latest status per account, and some accounts end up with an older status than they should. What is wrong, and how do you fix it? Messages are arriving out of order, or being redelivered, and the consumer applies them in arrival order. Give every event a per-entity version, and apply it with a conditional update that only succeeds for a newer version, so the check is atomic even with several consumers. Record each message ID in the same transaction to make redelivery after a crash harmless, quarantine messages that can never parse, and test it by delivering shuffled and duplicated events concurrently and comparing the result with the expected latest state.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Message arrival order is not necessarily business-event order, and correctness must survive the difference.",
    },
  ],
  simulationId: "sim-out-of-order-01",
  quizId: "quiz-out-of-order-01",
  codingChallengeId: "challenge-out-of-order",
  tags: [
    "ordering",
    "idempotency",
    "messaging",
    "sqlite",
    "heapq",
    "testing",
  ],
  published: true,
  version: 1,
});
