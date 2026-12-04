import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 5 (October 20, 2026). Issue #14. */
export const outboxAndReplaySafetyLesson = LessonSchema.parse({
  id: "lesson-outbox-and-replay-safety-01",
  slug: "outbox-and-replay-safety",
  title: "Atomicity Has Boundaries: Isolation, Outboxes, and Replay Safety",
  summary:
    "October 20 engineering lab: isolation anomalies and business invariants, the transactional outbox, replay-safe consumers, singledispatch, descriptors, and yield fixtures.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  learningObjectives: [
    "Name dirty, non-repeatable, and phantom reads, and test the business invariant they threaten",
    "Publish events reliably with a transactional outbox instead of a dual write",
    "Make consumers replay-safe with an event-ID marker written in the same transaction as the effect",
    "Dispatch on the runtime type of an argument with functools.singledispatch",
    "Reuse attribute validation with descriptors (__set_name__, __get__, __set__)",
    "Manage setup and teardown with yield fixtures and avoid shared mutable fixture state",
  ],
  prerequisites: [
    "Duplicate Writes: The Phantom POST",
    "Correct at the Boundary: Lost Updates, Traces, and Contracts",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A database transaction makes several database changes atomic. It cannot make a message broker, an email provider, or another service part of that same atomic step. Today's lab is about knowing exactly where that boundary sits, and building systems that stay correct on both sides of it.",
    },

    // 1. Isolation levels
    {
      type: "text",
      content:
        "1. Database isolation levels. Isolation decides what concurrent transactions can see of each other. Three anomalies to know: a dirty read sees another transaction's uncommitted change; a non-repeatable read gets a different value when it reads the same row twice, because someone committed an update in between; a phantom read gets a different set of rows when it repeats a query, because someone inserted or deleted matching rows. Two workers each process an $80 withdrawal from a $100 balance. Both read 100, both decide there is enough, and both write.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

def open_bank(path) -> sqlite3.Connection:
    db = sqlite3.connect(path, isolation_level=None)  # autocommit per statement
    db.execute("CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, balance INT)")
    return db

def balance(db) -> int:
    return db.execute("SELECT balance FROM accounts WHERE id = 1").fetchone()[0]

def test_check_then_act_breaks_the_invariant(tmp_path):
    worker_a = open_bank(tmp_path / "bank.db")
    worker_b = open_bank(tmp_path / "bank.db")       # a second, independent connection
    worker_a.execute("INSERT INTO accounts VALUES (1, 100)")

    seen_by_a = balance(worker_a)                     # both read 100 ...
    seen_by_b = balance(worker_b)
    assert seen_by_a >= 80 and seen_by_b >= 80        # ... so both checks pass
    worker_a.execute("UPDATE accounts SET balance = ? WHERE id = 1", (seen_by_a - 80,))
    worker_b.execute("UPDATE accounts SET balance = ? WHERE id = 1", (seen_by_b - 80,))

    assert balance(worker_a) == 20    # looks fine, but $160 was paid out of $100`,
      explanation:
        "Two connections and a forced interleaving reproduce the race deterministically. Note what the final assertion shows: every statement succeeded and the balance looks plausible. Only the business invariant (total paid out never exceeds the balance) reveals the bug.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

def withdraw(db: sqlite3.Connection, account_id: int, amount: int) -> bool:
    with db:
        cursor = db.execute(
            "UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?",
            (amount, account_id, amount),
        )
    return cursor.rowcount == 1

def test_only_one_withdrawal_fits(tmp_path):
    worker_a = sqlite3.connect(tmp_path / "bank.db")
    worker_b = sqlite3.connect(tmp_path / "bank.db")
    with worker_a:
        worker_a.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT)")
        worker_a.execute("INSERT INTO accounts VALUES (1, 100)")

    results = [withdraw(worker_a, 1, 80), withdraw(worker_b, 1, 80)]

    assert sorted(results) == [False, True]          # exactly one payout
    assert worker_b.execute("SELECT balance FROM accounts").fetchone() == (20,)`,
      explanation:
        "Moving the check into the UPDATE makes check and write one atomic statement, so there is no window to interleave. The alternatives are SELECT ... FOR UPDATE (lock the row first) or running the transaction at SERIALIZABLE and retrying on serialization failures.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Isolation guarantees differ by database. PostgreSQL's default READ COMMITTED allows non-repeatable reads and lost updates from read-then-write code; REPEATABLE READ and SERIALIZABLE reject some of those interleavings with errors you must retry. Run concurrency tests against the database you deploy, and assert the business invariant, not just that every transaction committed.",
    },

    // 2. Outbox
    {
      type: "text",
      content:
        "2. The transactional outbox. Updating a customer and then publishing CustomerUpdated is a dual write: the database commit succeeds, the publish fails, and downstream services never hear about the change. The outbox pattern writes the business change and an event row in the same transaction. A separate publisher reads unpublished rows, sends them to the broker, and marks them published.",
    },
    {
      type: "code",
      language: "python",
      code: `import json
import sqlite3
import uuid
import pytest

SCHEMA = """
CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
CREATE TABLE outbox_events (
    event_id     TEXT PRIMARY KEY,
    type         TEXT NOT NULL,
    payload      TEXT NOT NULL,
    published_at TEXT              -- NULL until the broker has it
);
"""

def update_email(db: sqlite3.Connection, customer_id: int, email: str) -> None:
    with db:  # the change and its event commit together, or not at all
        db.execute("UPDATE customers SET email = ? WHERE id = ?", (email, customer_id))
        db.execute(
            "INSERT INTO outbox_events (event_id, type, payload) VALUES (?, ?, ?)",
            (str(uuid.uuid4()), "CustomerUpdated",
             json.dumps({"customer_id": customer_id, "email": email})),
        )

def publish_pending(db: sqlite3.Connection, broker) -> int:
    pending = db.execute(
        "SELECT event_id, type, payload FROM outbox_events "
        "WHERE published_at IS NULL ORDER BY rowid"
    ).fetchall()
    for event_id, event_type, payload in pending:
        broker.send({"event_id": event_id, "type": event_type, **json.loads(payload)})
        with db:  # a crash before this line means the event is sent again later
            db.execute(
                "UPDATE outbox_events SET published_at = datetime('now') WHERE event_id = ?",
                (event_id,),
            )
    return len(pending)

class FlakyBroker:
    def __init__(self):
        self.up = False
        self.received = []

    def send(self, message: dict) -> None:
        if not self.up:
            raise ConnectionError("broker unavailable")
        self.received.append(message)

def test_broker_outage_after_commit_loses_nothing():
    db = sqlite3.connect(":memory:")
    db.executescript(SCHEMA)
    with db:
        db.execute("INSERT INTO customers VALUES (1, 'old@example.com')")
    broker = FlakyBroker()

    update_email(db, 1, "new@example.com")
    with pytest.raises(ConnectionError):
        publish_pending(db, broker)

    assert db.execute("SELECT email FROM customers").fetchone() == ("new@example.com",)
    assert db.execute(
        "SELECT count(*) FROM outbox_events WHERE published_at IS NULL"
    ).fetchone() == (1,)

    broker.up = True                                   # the broker recovers
    assert publish_pending(db, broker) == 1
    assert broker.received[0]["type"] == "CustomerUpdated"
    assert publish_pending(db, broker) == 0            # nothing left to send`,
      explanation:
        "The test simulates a broker outage immediately after the commit and checks all three promises: the business update stays committed, the event stays in the outbox, and publishing resumes when the broker recovers.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "The outbox gives at-least-once delivery, not exactly-once. If the publisher crashes after broker.send() succeeds but before the row is marked published, the event is sent again on restart. That is why the consumer side must be idempotent.",
    },

    // 3. Replay safety
    {
      type: "text",
      content:
        "3. Duplicate events and replay safety. Brokers redeliver, publishers retry, and operators replay history after incidents. A replay-safe consumer applies each business effect once no matter how often it sees the event. Duplicate Writes: The Phantom POST used idempotency keys for HTTP requests; the same idea works for events. Insert a processed-event marker with a unique event_id and apply the business change in the same transaction, so they succeed or fail together.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

SCHEMA = """
CREATE TABLE processed_events (event_id TEXT PRIMARY KEY);
CREATE TABLE receipts (invoice_id INTEGER PRIMARY KEY);   -- one receipt per invoice
"""

def handle_invoice_paid(db: sqlite3.Connection, event: dict) -> bool:
    """Return True if this delivery applied the business effect."""
    try:
        with db:  # marker and effect commit together or roll back together
            db.execute("INSERT INTO processed_events VALUES (?)", (event["event_id"],))
            db.execute("INSERT INTO receipts VALUES (?)", (event["invoice_id"],))
    except sqlite3.IntegrityError:
        return False      # already handled: a duplicate delivery or a duplicate operation
    return True

def test_duplicate_delivery_has_one_effect():
    db = sqlite3.connect(":memory:")
    db.executescript(SCHEMA)
    event = {"event_id": "evt_123", "type": "invoice.paid", "invoice_id": 456}

    results = [handle_invoice_paid(db, event) for _ in range(3)]

    assert results == [True, False, False]
    assert db.execute("SELECT count(*) FROM receipts").fetchone() == (1,)

def test_new_event_id_for_the_same_payment_is_still_one_receipt():
    db = sqlite3.connect(":memory:")
    db.executescript(SCHEMA)
    handle_invoice_paid(db, {"event_id": "evt_123", "invoice_id": 456})

    assert handle_invoice_paid(db, {"event_id": "evt_999", "invoice_id": 456}) is False
    assert db.execute("SELECT count(*) FROM processed_events").fetchone() == (1,)`,
      explanation:
        "The second test is the important nuance: event-ID deduplication does not stop two different events from describing the same business operation. The primary key on receipts.invoice_id is the business-level uniqueness rule that catches it, and because both inserts share a transaction, the rejected delivery leaves no marker behind.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Treat duplicate delivery as a normal operating condition. Every consumer test suite should deliver the same event at least twice and assert that the business effect happened exactly once.",
    },

    // 4. singledispatch
    {
      type: "text",
      content:
        "4. functools.singledispatch. A singledispatch function picks an implementation based on the runtime type of its first argument. It suits ingestion pipelines that normalize values arriving as different types, without a growing if/elif isinstance chain.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import singledispatch
import pytest

@singledispatch
def normalize(value):
    raise TypeError(f"Unsupported type: {type(value).__name__}")

@normalize.register
def _(value: str) -> str:
    return value.strip()

@normalize.register
def _(value: float) -> float:
    return round(value, 2)

def test_each_registered_type():
    assert normalize("  signal  ") == "signal"
    assert normalize(14.074123) == 14.07

def test_unregistered_types_fail_loudly():
    with pytest.raises(TypeError):
        normalize(14)          # int is not float: register it explicitly if you want it
    with pytest.raises(TypeError):
        normalize(b"signal")`,
      explanation:
        "Test every registered implementation and at least one unsupported type. The int case surprises people: the annotation says float, and int is not a subclass of float, so 14 falls through to the base function. Dispatch looks only at the first argument, never at the others.",
    },

    // 5. Descriptors
    {
      type: "text",
      content:
        "5. Descriptors. A descriptor is an object stored on a class that controls how an attribute is read, assigned, or deleted. property, classmethod, and most ORM fields are descriptors. __set_name__ tells the descriptor which attribute name it was assigned to, so one validator class can guard many fields.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

class PositiveNumber:
    def __set_name__(self, owner, name):
        self.name = name                      # "frequency", learned from the class body

    def __get__(self, instance, owner):
        if instance is None:
            return self                       # accessed on the class itself
        return instance.__dict__[self.name]

    def __set__(self, instance, value):
        if value <= 0:
            raise ValueError(f"{self.name} must be positive")
        instance.__dict__[self.name] = value

class Signal:
    frequency = PositiveNumber()
    bandwidth = PositiveNumber()

    def __init__(self, frequency, bandwidth):
        self.frequency = frequency            # goes through PositiveNumber.__set__
        self.bandwidth = bandwidth

@pytest.mark.parametrize("bad", [0, -14.074])
def test_rejects_non_positive_values(bad):
    with pytest.raises(ValueError, match="frequency"):
        Signal(bad, 2.5)

def test_validates_later_assignments_too():
    signal = Signal(14.074, 2.5)
    with pytest.raises(ValueError, match="bandwidth"):
        signal.bandwidth = 0
    assert signal.bandwidth == 2.5`,
      explanation:
        "Because PositiveNumber defines __set__, it is a data descriptor and takes priority over the instance __dict__, so every assignment is validated, not just the one in __init__. For ordinary application code, property, dataclasses, or Pydantic are usually simpler; reach for descriptors when the same rule repeats across many attributes.",
    },

    // 6. Fixtures
    {
      type: "text",
      content:
        "6. Advanced pytest fixtures. In a yield fixture, everything before yield is setup and everything after it is teardown. pytest runs the teardown even when the test fails, which makes yield fixtures the right home for temporary databases, test clients, fake brokers, and dependency overrides.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import pytest

@pytest.fixture
def db(tmp_path):
    connection = sqlite3.connect(tmp_path / "test.db")   # fresh file per test
    connection.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, status TEXT)")
    yield connection                                    # the test runs here
    connection.close()                                  # teardown, even if the test failed

def test_insert(db):
    db.execute("INSERT INTO observations VALUES (1, 'processed')")
    assert db.execute("SELECT count(*) FROM observations").fetchone() == (1,)

def test_starts_empty(db):
    assert db.execute("SELECT count(*) FROM observations").fetchone() == (0,)`,
      explanation:
        "test_starts_empty passes in any order because each test gets its own database. Share one connection at session scope (built with tmp_path_factory, since tmp_path is function-scoped) and it fails whenever test_insert runs first: that is the classic shared-mutable-state pitfall.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Use function scope when isolation matters. Wider scopes (module, session) are for expensive, read-only resources such as a started container or a compiled schema; if a wide fixture must hold mutable state, reset it in a function-scoped fixture that depends on it.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Build a mini transactional outbox for incoming radio observations. (1) Store the observation in SQLite. (2) Insert an ObservationReceived event into an outbox table in the same transaction. (3) Implement a publisher that reads unpublished events. (4) Simulate a broker failure during publishing. (5) Verify that the event remains available for a later retry. (6) Process the same event twice and verify that the consumer records its business effect only once.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import pytest

@pytest.fixture
def db(tmp_path):
    connection = sqlite3.connect(tmp_path / "atlas.db")
    connection.executescript("""
        CREATE TABLE observations (id INTEGER PRIMARY KEY, receiver TEXT, signal_db REAL);
        CREATE TABLE outbox_events (event_id TEXT PRIMARY KEY, type TEXT,
                                    payload TEXT, published_at TEXT);
        CREATE TABLE processed_events (event_id TEXT PRIMARY KEY);
    """)
    yield connection
    connection.close()

def receive_observation(db, receiver: str, signal_db: float) -> int:
    ...  # TODO: one transaction: INSERT observation + INSERT ObservationReceived

def publish_pending(db, broker) -> int:
    ...  # TODO: send unpublished rows in order; mark each published after send

def consume(db, event: dict) -> bool:
    ...  # TODO: marker + business effect in one transaction; False on duplicates

def test_broker_failure_keeps_event_for_retry(db): ...
def test_same_event_twice_has_one_effect(db): ...`,
      explanation:
        "Bonus: the db fixture already gives every test a fresh temporary database. Advanced: write a test where the broker accepts the event but the publisher crashes before marking it published. Run the publisher again: the event is delivered twice, and your idempotent consumer must still record one effect.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: How would you guarantee that a database update and an event publication remain consistent? Use the transactional outbox: write the business change and an event record in the same database transaction, and let a separate publisher deliver pending events and retry failures. Because a crash can happen after publishing but before recording delivery, delivery is at-least-once, so make consumers idempotent with event identifiers and database constraints. This avoids a distributed transaction while keeping delivery reliable.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Atomicity has boundaries. A database transaction can make many database changes atomic; it cannot make an external API call or a message publication part of the same atomic operation. Know where those boundaries are, and design and test for both sides of them.",
    },
  ],
  simulationId: "sim-outbox-and-replay-safety-01",
  quizId: "quiz-outbox-and-replay-safety-01",
  tags: [
    "isolation-levels",
    "transactional-outbox",
    "idempotency",
    "event-driven",
    "functools",
    "descriptors",
    "pytest-fixtures",
  ],
  published: true,
  version: 1,
});
