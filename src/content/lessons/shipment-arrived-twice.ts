import { LessonSchema } from "../../schemas/lesson";

export const shipmentArrivedTwiceLesson = LessonSchema.parse({
  id: "lesson-shipment-arrived-twice",
  slug: "shipment-arrived-twice",
  title: "The Shipment That Arrived Twice",
  summary:
    "A worker commits a shipment, crashes before acknowledging it, and the message comes back. Make the handler idempotent by recording the event and its effect in one transaction, and test the crash window.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-shipment-arrived-twice",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain why acknowledging after processing gives at-least-once delivery, and what that costs",
    "Use a message's idempotency key to recognize a redelivery",
    "Store processed keys durably, in the same transaction as the business effect",
    "Explain why check-then-insert deduplication fails under concurrent delivery",
    "Test repeated, distinct, concurrent and failing deliveries against a real database",
  ],
  prerequisites: ["Basic SQL (SELECT, INSERT and UPDATE)", "The Missing Supply Crate", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "The supply depot at Sage Outpost learns about deliveries from a message broker: a service that holds messages in a queue until a worker takes and processes them. Each message says something like 'shipment S-118: 5 crates for Sage Outpost'. The depot's worker takes a message, adds the crates to the outpost's stock, commits, and then acknowledges the message, telling the broker it is done so the broker can delete it. One night the worker commits the stock change and crashes before sending the acknowledgment. The broker never hears back, assumes the message was lost, and delivers it again to the restarted worker, which adds the crates a second time. Five crates arrived; the books say ten.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def handle_naive(conn: sqlite3.Connection, message: dict) -> None:
    with conn:
        conn.execute(
            "UPDATE stock SET crates = crates + ? WHERE outpost = ?",
            (message["crates"], message["outpost"]),
        )
    # If the worker crashes here, before ack(), the broker redelivers
    # the message and this function adds the crates again.`,
      explanation:
        "Executable. The update itself is atomic and correct. The problem is what happens around it: nothing records that this message has already been applied, so a second delivery looks exactly like a first one.",
    },
    {
      type: "text",
      content:
        "1. Delivery guarantees come from when you acknowledge. If the worker acknowledged before processing, a crash in between would lose the message: at-most-once delivery. Acknowledging after processing, as the depot does, means a crash in between causes a redelivery: at-least-once delivery, the usual choice because losing a shipment record is worse than seeing it twice. What no broker can promise is exactly-once delivery across a crash, because the broker can't tell 'processed but not acknowledged' from 'never processed'. So with at-least-once delivery, duplicates are not a bug in the broker. They are a normal input your handler must expect.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "The crash window is the gap between committing the effect and acknowledging the message. It is short, but every worker restart, deploy or timeout that lands in it produces a duplicate. A handler that is only correct when that window is never hit is not correct.",
    },
    {
      type: "text",
      content:
        "2. Recognize the duplicate with an idempotency key. An operation is idempotent when applying it twice has the same effect as applying it once. Adding 5 crates is not idempotent; 'apply shipment S-118' can be, if the handler remembers which shipments it has applied. The shipment id is the idempotency key: a unique identifier the producer assigned when the event was created, carried unchanged on every delivery. It tells a redelivery of S-118 apart from a genuinely new shipment S-119 that happens to have the same contents. (Duplicate Writes: The Phantom POST used the same idea for HTTP requests, where the client generates the key.)",
    },
    {
      type: "text",
      content:
        "3. Remember durably, and in the same transaction. Where the handler records processed keys matters. A Python set in memory forgets everything on restart, which is exactly when redeliveries arrive, and isn't shared between workers. The record has to live in the database. And it has to commit in the same transaction as the effect. If the key commits first and the worker crashes before the effect, the redelivery is skipped and the shipment is lost. If the effect commits first and the worker crashes before the key, the redelivery is applied again. Only one transaction holding both makes the pair all-or-nothing. Finally, don't check-then-insert: two workers that receive the same message at once can both look up the key, both find nothing, and both apply it, the same race as The Missing Supply Crate. Let a uniqueness constraint decide instead.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

SCHEMA = """
CREATE TABLE accounts (account TEXT PRIMARY KEY,
                       balance INTEGER NOT NULL CHECK (balance >= 0));
CREATE TABLE ledger (event_id TEXT PRIMARY KEY,
                     account TEXT NOT NULL, amount INTEGER NOT NULL);
"""


def apply_payment(conn: sqlite3.Connection, event: dict) -> bool:
    """Apply a payment event at most once. True if applied, False for a duplicate."""
    with conn:  # one transaction: commits both rows or neither
        recorded = conn.execute(
            "INSERT INTO ledger (event_id, account, amount) VALUES (?, ?, ?)"
            " ON CONFLICT (event_id) DO NOTHING",
            (event["id"], event["account"], event["amount"]),
        )
        if recorded.rowcount == 0:
            return False                     # seen before: nothing to do
        changed = conn.execute(
            "UPDATE accounts SET balance = balance + ? WHERE account = ?",
            (event["amount"], event["account"]),
        )
        if changed.rowcount != 1:
            raise KeyError(event["account"])  # rolls back the ledger row too
    return True`,
      explanation:
        "Executable. A worked example from a different scenario, a payment ledger: the effect row carries the event id as its primary key. ON CONFLICT DO NOTHING lets the primary key decide atomically whether this event is new; a concurrent duplicate waits for the first transaction and then finds the key taken. Any exception inside the with block rolls back both statements, so a failed effect never leaves the key behind to block a corrected redelivery.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "The guarantee stops at the transaction boundary. Inside it, the effect happens exactly once per key. A side effect outside the database, such as an email or a call to another service, can still happen twice; the transactional outbox in The Dispatch That Never Left, later on the trail, is the standard way to extend the guarantee. And a worker can still crash after commit and before acknowledging, so the broker will still redeliver: idempotency makes the redelivery harmless, it doesn't prevent it.",
    },
    {
      type: "text",
      content:
        "4. Testing the crash window and its neighbours. What failure is reproduced? A redelivery after a crash: the same event handled twice. How is it controlled? Call the handler twice with the same event, the second call standing in for the broker's redelivery, then check from a separate connection what actually committed. What invariant is verified? Each event id changes the balance once. Which assertions establish it? The return values (True, then False), the balance, and the number of ledger rows. Add three neighbours: distinct events must both apply; an effect that fails must leave no key behind; and two concurrent deliveries of one event must apply once. What could mislead? A mocked database can record that both statements were called but can't show they commit together or roll back together. Test atomicity against a real database.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading

import pytest

from ledger import SCHEMA, apply_payment


@pytest.fixture
def db(tmp_path):
    path = tmp_path / "ledger.db"
    conn = sqlite3.connect(path)
    conn.executescript(SCHEMA)
    conn.execute("INSERT INTO accounts VALUES ('sage', 0)")
    conn.commit()
    yield path, conn
    conn.close()


def committed(path) -> tuple[int, int]:
    """Balance and ledger size as another connection sees them."""
    other = sqlite3.connect(path)
    balance = other.execute("SELECT balance FROM accounts").fetchone()[0]
    rows = other.execute("SELECT COUNT(*) FROM ledger").fetchone()[0]
    other.close()
    return balance, rows


def test_redelivery_after_crash_is_ignored(db):
    path, conn = db
    event = {"id": "P-7", "account": "sage", "amount": 5}
    assert apply_payment(conn, event) is True   # committed, then the worker "crashes"
    assert apply_payment(conn, event) is False  # the broker redelivers
    assert committed(path) == (5, 1)


def test_distinct_events_both_apply(db):
    path, conn = db
    apply_payment(conn, {"id": "P-7", "account": "sage", "amount": 5})
    apply_payment(conn, {"id": "P-8", "account": "sage", "amount": 5})
    assert committed(path) == (10, 2)


def test_failed_effect_leaves_no_key(db):
    path, conn = db
    with pytest.raises(sqlite3.IntegrityError):  # balance would go negative
        apply_payment(conn, {"id": "P-9", "account": "sage", "amount": -3})
    assert committed(path) == (0, 0)


def test_concurrent_duplicates_apply_once(db):
    path, _ = db
    event = {"id": "P-10", "account": "sage", "amount": 5}
    start, results = threading.Barrier(2), []

    def deliver():
        conn = sqlite3.connect(path, timeout=5)
        start.wait(timeout=2)
        results.append(apply_payment(conn, event))
        conn.close()

    threads = [threading.Thread(target=deliver) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=5)
    assert sorted(results) == [False, True]
    assert committed(path) == (5, 1)`,
      explanation:
        "Executable with pytest, against a real SQLite file. committed() reads through a second connection, so it sees only what was really committed. The failing-effect test uses the CHECK constraint to make the balance update fail after the ledger row was inserted, and proves the ledger row rolled back with it.",
    },
    {
      type: "text",
      content:
        "5. Debrief. At-least-once delivery is the price of never losing a message, so redeliveries are certain. Make each handler idempotent: identify the event by a key the producer assigned, store that key durably, and commit it in the same transaction as the effect, letting a uniqueness constraint settle concurrent duplicates. Claim exactly-once only for what that one transaction covers. Test redelivery, distinct events, failure and concurrency against a real database, because a mock can't prove atomicity.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Expect every message twice. Record what you've applied in the same transaction as applying it, and let the database's uniqueness constraint decide what's new.",
    },
  ],
  simulationId: "sim-shipment-arrived-twice",
  quizId: "quiz-shipment-arrived-twice",
  tags: ["messaging", "at-least-once", "idempotency", "transactions", "sqlite", "pytest"],
  published: true,
  version: 1,
});
