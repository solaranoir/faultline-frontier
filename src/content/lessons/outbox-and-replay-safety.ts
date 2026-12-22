import { LessonSchema } from "../../schemas/lesson";

/**
 * Daily Engineering Brief, Edition 5 (October 20, 2026). Issue #14.
 * Issue 329 split its topics into six lessons; this module is now the
 * cumulative lab that combines them. Same id and slug, so progress carries over.
 */
export const outboxAndReplaySafetyLesson = LessonSchema.parse({
  id: "lesson-outbox-and-replay-safety-01",
  slug: "outbox-and-replay-safety",
  title: "Both Sides of the Boundary: The Radio Observation Relay",
  summary:
    "Build the relay that carries radio observations from the ledger office to the weather desk: a validated producer that writes the observation and its event atomically, a publisher that survives outages and crashes, and a consumer that counts each observation exactly once. Prove it with deterministic failure injection and a business total you can check.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-observation-relay",
  estimatedMinutes: 45,
  learningObjectives: [
    "Draw the producer and consumer transaction boundaries, and explain what crosses the gap between them",
    "Validate an observation, then persist it and its outbox event in one transaction with a stable event id",
    "Publish pending events in order through controlled broker failures, including a crash after the broker accepted an event",
    "Consume events with targeted duplicate detection on event and business identity, acknowledging only after commit",
    "Verify an independently measurable business effect under a seeded schedule of failures and redeliveries",
  ],
  prerequisites: [
    "Atomicity Has Boundaries: Database Isolation and Business Invariants",
    "The Dispatch That Never Left: Transactional Outboxes",
    "The Echo That Arrived Twice: Replay-Safe Consumers",
    "Leave No Trace: Advanced pytest Fixtures and Resource Lifecycle",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A database transaction can make several database changes atomic. It cannot make a message broker, or another service's database, part of that same atomic step. The ledger office records radio observations from the stations; the weather desk keeps a tally of observations per station. Between them sit two databases, two transactions and a broker that can be down, slow or repetitive. Today you build the whole path and prove that, whatever fails, every recorded observation is counted exactly once.",
    },
    {
      type: "text",
      content:
        "45-MINUTE LAB: Build the radio observation relay. (1) Validate each observation before touching the database. (2) Store the observation and an ObservationReceived event in the producer's outbox in one transaction, with an event id chosen once. (3) Publish pending events in order, marking each only after the broker accepts it, and stop at the first failure. (4) Consume each event in one transaction on the consumer's database, detecting duplicates by event id and by observation id. (5) Inject failures deterministically: a failing outbox write, a refused send, a publisher killed after the broker accepted, a failing consumer write. (6) Check the business effect: each station's tally equals the observations recorded for it. (7) Run a seeded schedule of refusals and redeliveries and check it again.",
    },
    {
      type: "text",
      content:
        "1. Two boundaries and a gap. The producer and the consumer each have their own SQLite database, as two services would. Each side can make its own writes atomic; nothing makes both sides atomic together, and the broker sits in the gap. The outbox carries the producer's promise across that gap durably, and the consumer's markers make repeated deliveries harmless. The station tallies are the business effect, and they are what the tests measure, independently of any of the plumbing.",
    },
    {
      type: "code",
      language: "python",
      code: `PRODUCER = """
CREATE TABLE observations (id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL);
CREATE TABLE outbox (
    position INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE, type TEXT NOT NULL,
    payload TEXT NOT NULL, published_at TEXT
);
"""

CONSUMER = """
CREATE TABLE processed_events (
    event_id TEXT PRIMARY KEY, observation_id INTEGER NOT NULL, outcome TEXT NOT NULL
);
CREATE TABLE counted_observations (observation_id INTEGER PRIMARY KEY);
CREATE TABLE station_tallies (station TEXT PRIMARY KEY, observations INTEGER NOT NULL);
"""`,
      explanation:
        "Executable as a module. The producer has observations and outbox; the consumer has processed_events (event identity), counted_observations (business identity) and station_tallies (the effect).",
    },
    {
      type: "text",
      content:
        "2. The contract. Implement three functions in relay.py. Each docstring states what the tests will check. The Dispatch That Never Left built the producer and the relay, and The Echo That Arrived Twice built the consumer; the lab is where they have to work together.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


class InvalidObservation(ValueError):
    """The observation can't be accepted; nothing was stored."""


def receive_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:
    """Producer. Validate first: a non-blank station (stored stripped) and a finite
    int or float signal_db, not a bool, from -200 to 50; otherwise InvalidObservation.
    Then, in one transaction, INSERT the observation and an ObservationReceived
    outbox row with a new event_id and a JSON payload. Return the event_id."""
    ...


def publish_pending(conn: sqlite3.Connection, broker) -> int:
    """Relay. Send pending rows in position order with their stored event_id; mark
    each published, and commit, only after broker.send returns. Stop at the first
    failure and let it propagate. Never hold a transaction across a send."""
    ...


def consume(conn: sqlite3.Connection, message: dict) -> str:
    """Consumer. In one transaction, committed before returning: "duplicate" for an
    event_id seen before; "already_counted" (recorded) for a new event_id whose
    observation was counted; otherwise "applied", adding 1 to the station's tally.
    Use ON CONFLICT DO NOTHING and the row count; let other errors propagate."""
    ...`,
      explanation:
        "Illustrative: the starting point, to be filled in. Keep the signatures and the exception class; the tests import them by name.",
    },
    {
      type: "text",
      content:
        "3. Decisions that make it hold. Producer: validate before opening a transaction, so an invalid observation stores nothing; reject bools explicitly, because bool is a subclass of int; choose the event id inside receive_observation and store it. Relay: send, then mark, and commit each mark on its own; stop at the first refused send so events never overtake each other; never call the broker with a transaction open. Consumer: INSERT ... ON CONFLICT DO NOTHING for the event id, then for the observation id, checking the row count each time; record a new event id for counted work as already_counted; let any other error raise, so the message is not acknowledged and the broker redelivers it.",
    },
    {
      type: "text",
      content:
        "4. Deterministic failure injection. No live broker and no real crashes. QueueBroker accepts messages into a list and refuses chosen send numbers. failing_on makes a connection fail any statement that contains a given fragment: the outbox INSERT for a producer failure, the outbox UPDATE for a publisher killed between send and mark, the tally write for a consumer failure. drain() plays the broker's redelivery by handing some messages to the consumer twice. The seeded test uses random.Random(329), so its schedule of refusals and redeliveries is the same on every run, and a failure is reproducible.",
    },
    {
      type: "code",
      language: "python",
      code: `import contextlib
import json
import random
import sqlite3

import pytest

from relay import InvalidObservation, consume, publish_pending, receive_observation
from schemas import CONSUMER, PRODUCER


class QueueBroker:
    """Accepts messages into a queue; refuses the sends whose numbers are in refuse."""

    def __init__(self, refuse=()):
        self.refuse, self.calls, self.queue = set(refuse), 0, []

    def send(self, message):
        self.calls += 1
        if self.calls in self.refuse:
            raise ConnectionError("broker unavailable")
        self.queue.append(json.loads(json.dumps(message)))     # as if serialized

    def drain(self, conn, redeliver_every=0):
        for n, message in enumerate(self.queue, start=1):
            consume(conn, dict(message))
            if redeliver_every and n % redeliver_every == 0:
                consume(conn, dict(message))                    # the broker redelivers
        self.queue.clear()


def failing_on(fragment):
    """A Connection class whose execute raises when a statement contains fragment."""

    class Failing(sqlite3.Connection):
        def execute(self, sql, parameters=()):
            if fragment in sql:
                raise sqlite3.OperationalError("injected failure")
            return super().execute(sql, parameters)

    return Failing


@pytest.fixture
def paths(tmp_path):
    made = []
    for name, schema in (("producer.db", PRODUCER), ("consumer.db", CONSUMER)):
        with contextlib.closing(sqlite3.connect(tmp_path / name)) as setup:
            setup.executescript(schema)
        made.append(tmp_path / name)
    return made


@pytest.fixture
def producer(paths):
    with contextlib.closing(sqlite3.connect(paths[0])) as connection:
        yield connection


@pytest.fixture
def consumer(paths):
    with contextlib.closing(sqlite3.connect(paths[1])) as connection:
        yield connection


def tallies(conn):
    return dict(conn.execute("SELECT station, observations FROM station_tallies"))


def pending(conn):
    return [r[0] for r in conn.execute(
        "SELECT event_id FROM outbox WHERE published_at IS NULL ORDER BY position")]


@pytest.mark.parametrize("station, signal_db", [
    ("  ", -10.0), (None, -10.0), ("KX-7", True), ("KX-7", float("nan")), ("KX-7", 50.5),
])
def test_invalid_observations_store_nothing(producer, station, signal_db):
    with pytest.raises(InvalidObservation):
        receive_observation(producer, station, signal_db)
    assert producer.execute("SELECT count(*) FROM outbox").fetchone() == (0,)


def test_producer_boundary_is_atomic(paths, producer):
    with contextlib.closing(sqlite3.connect(paths[0], factory=failing_on("INTO outbox"))) as broken:
        with pytest.raises(sqlite3.OperationalError):
            receive_observation(broken, "KX-7", -12.0)
    assert producer.execute("SELECT count(*) FROM observations").fetchone() == (0,)


def test_outage_delays_but_loses_nothing(producer, consumer):
    ids = [receive_observation(producer, "KX-7", -12.0) for _ in range(3)]
    broker = QueueBroker(refuse={2})
    with pytest.raises(ConnectionError):
        publish_pending(producer, broker)
    assert pending(producer) == ids[1:]
    publish_pending(producer, broker)
    broker.drain(consumer)
    assert tallies(consumer) == {"KX-7": 3}


def test_crash_after_broker_accepted_counts_once(paths, producer, consumer):
    event_id = receive_observation(producer, "KX-7", -12.0)
    broker = QueueBroker()
    with contextlib.closing(sqlite3.connect(paths[0], factory=failing_on("UPDATE outbox"))) as crashing:
        with pytest.raises(sqlite3.OperationalError):
            publish_pending(crashing, broker)       # accepted, never marked
    publish_pending(producer, broker)               # the restarted relay
    assert [m["event_id"] for m in broker.queue] == [event_id, event_id]
    broker.drain(consumer)
    assert tallies(consumer) == {"KX-7": 1}


def test_consumer_boundary_rolls_back_for_redelivery(paths, producer, consumer):
    receive_observation(producer, "KX-7", -12.0)
    broker = QueueBroker()
    publish_pending(producer, broker)
    with contextlib.closing(sqlite3.connect(paths[1], factory=failing_on("station_tallies"))) as broken:
        with pytest.raises(sqlite3.OperationalError):
            consume(broken, dict(broker.queue[0]))  # not acknowledged
    assert consume(consumer, dict(broker.queue[0])) == "applied"
    assert tallies(consumer) == {"KX-7": 1}


def test_replay_under_a_new_event_id(producer, consumer):
    receive_observation(producer, "KX-7", -12.0)
    broker = QueueBroker()
    publish_pending(producer, broker)
    original = broker.queue[0]
    assert consume(consumer, original) == "applied"
    assert consume(consumer, dict(original, event_id="replayed")) == "already_counted"
    assert tallies(consumer) == {"KX-7": 1}


def test_seeded_failures_keep_the_invariant(producer, consumer):
    rng = random.Random(329)                        # same schedule every run
    broker = QueueBroker(refuse={n for n in range(1, 80) if rng.random() < 0.25})
    expected = {}
    for _ in range(30):
        station = rng.choice(["KX-7", "KX-9", "QN-2"])
        receive_observation(producer, station, rng.uniform(-150, 40))
        expected[station] = expected.get(station, 0) + 1
        with contextlib.suppress(ConnectionError):
            publish_pending(producer, broker)
        broker.drain(consumer, redeliver_every=3)
    while pending(producer):
        with contextlib.suppress(ConnectionError):
            publish_pending(producer, broker)
    broker.drain(consumer, redeliver_every=2)
    assert tallies(consumer) == expected            # every observation counted exactly once`,
      explanation:
        "Executable with pytest, with schemas.py and your relay.py beside it. The fixtures use contextlib.closing, so every connection is closed even when a test fails. The last test is the invariant: thirty observations, about a quarter of the sends refused, every second or third delivery repeated, and each station's tally must equal what was recorded.",
    },
    {
      type: "text",
      content:
        "5. What the tests prove, boundary by boundary. Producer boundary: an invalid observation stores nothing, and a failing outbox write takes the observation with it. The gap: a refused send delays delivery without losing or reordering anything, and a crash after acceptance produces a duplicate with the same event id. Consumer boundary: a failing write keeps no marker, so the redelivery applies; a replay under a new event id is recognized by the observation id. The invariant ties them together: the business total is right however the failures fell.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Stretch goals: run two publishers against the same outbox and make them claim rows so no event is sent by both; add a retention job that prunes old processed_events while counted_observations keeps late replays harmless; park an event that fails every time after three attempts, so it stops blocking the events behind it. The Proving Grounds challenge for this lab is optional and grades the same three functions.",
    },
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
  tags: ["transactional-outbox", "idempotency", "event-driven", "sqlite", "pytest-fixtures", "testing"],
  published: true,
  version: 2,
});
