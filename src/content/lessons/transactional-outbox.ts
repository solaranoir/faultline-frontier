import { LessonSchema } from "../../schemas/lesson";

/** Issue 329: the transactional outbox section of Atomicity Has Boundaries, corrected and expanded. */
export const transactionalOutboxLesson = LessonSchema.parse({
  id: "lesson-transactional-outbox",
  slug: "transactional-outbox",
  title: "The Dispatch That Never Left: Transactional Outboxes",
  summary:
    "The broker restarted for forty seconds, and every observation recorded in that window was saved but never announced. See why committing and then publishing is a dual write, write the event into the same transaction as the change, publish it with a relay that survives outages and crashes, and spell out exactly what at-least-once publication assumes.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-transactional-outbox",
  estimatedMinutes: 35,
  learningObjectives: [
    "Explain the dual-write failure: why neither committing first nor publishing first keeps a database and a broker in step",
    "Write a business change and its event in one transaction with a transactional outbox, using an event id chosen once and stored",
    "Publish pending events in order, marking each only after the broker accepts it, and explain why a crash between the two causes a duplicate",
    "List the assumptions behind eventual at-least-once publication, and the limits of a single polling publisher",
    "Test producer rollback, broker outages and a crash after broker acceptance with deterministic fakes, without a live broker",
  ],
  prerequisites: [
    "Atomicity Has Boundaries: Database Isolation and Business Invariants",
    "Correct at the Boundary: The Observation Correction Service",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Phantom Flats ledger office records every radio observation that comes in from the stations, and two other services depend on hearing about them: the weather desk and the atlas. They learn only through ObservationReceived events on the message broker. Last Tuesday the broker restarted and was gone for forty seconds. Every observation recorded in that window is in the ledger, and none of them was ever announced. Nothing crashed, and no error reached a user. The ledger office simply had no record that it still owed those dispatches.",
    },
    {
      type: "text",
      content:
        "1. The dual write. The handler saves the observation and then publishes the event. Those are writes to two different systems, and no transaction spans both. If the publish fails after the commit, the change exists and the event never will. Swapping the order doesn't help: publish first, and a failed commit leaves an event announcing an observation that doesn't exist. Retrying the publish inside the handler narrows the gap but can't close it, because the process can crash, be redeployed or time out between the commit and the retry. Whatever is owed has to be written down somewhere durable before the handler can forget it.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing


class DownBroker:
    def send(self, message: dict) -> None:
        raise ConnectionError("broker restarting")


def receive_observation(db: sqlite3.Connection, broker, station: str, signal_db: float) -> None:
    with db:
        cursor = db.execute(
            "INSERT INTO observations (station, signal_db) VALUES (?, ?)", (station, signal_db)
        )
    # The commit is done. Now tell everyone else.
    broker.send({"type": "ObservationReceived", "observation_id": cursor.lastrowid})


with closing(sqlite3.connect(":memory:")) as db:
    db.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, station TEXT, signal_db REAL)")
    try:
        receive_observation(db, DownBroker(), "KX-7", -12.5)
    except ConnectionError as error:
        print("publish failed:", error)
    print("stored:", db.execute("SELECT count(*) FROM observations").fetchone()[0])   # 1
    # Nothing records that an ObservationReceived event is still owed.`,
      explanation:
        "Executable. The observation is committed and the error is reported, but nothing durable remembers that an event is owed. The caller might retry the whole request, which would store the observation twice, or give up, which loses the event.",
    },
    {
      type: "text",
      content:
        "2. Put the promise in the same transaction. A distributed transaction (two-phase commit) across the database and the broker would make both writes atomic, but most brokers don't support it, and it couples the availability and latency of the two systems. The transactional outbox avoids it. The handler writes the business change and a row describing the event to an outbox table in the same database, in the same transaction. Either both commit or neither does, so an event can no longer be lost between them. A separate relay, the publisher, later reads unpublished rows and sends them to the broker. Choose the event id when the row is written and store it. Every later attempt to send that event reuses it, which is what lets consumers recognize a repeat.",
    },
    {
      type: "code",
      language: "python",
      code: `import json
import sqlite3
import uuid

SCHEMA = """
CREATE TABLE observations (id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL);
CREATE TABLE outbox (
    position     INTEGER PRIMARY KEY,      -- publication order
    event_id     TEXT NOT NULL UNIQUE,     -- chosen once, here, and never changed
    type         TEXT NOT NULL,
    payload      TEXT NOT NULL,
    published_at TEXT                      -- NULL until the broker has confirmed it
);
"""


def receive_observation(db: sqlite3.Connection, station: str, signal_db: float) -> str:
    event_id = str(uuid.uuid4())
    with db:  # the observation and its event commit together, or not at all
        cursor = db.execute(
            "INSERT INTO observations (station, signal_db) VALUES (?, ?)", (station, signal_db)
        )
        payload = {"observation_id": cursor.lastrowid, "station": station, "signal_db": signal_db}
        db.execute(
            "INSERT INTO outbox (event_id, type, payload) VALUES (?, ?, ?)",
            (event_id, "ObservationReceived", json.dumps(payload)),
        )
    return event_id


def publish_pending(db: sqlite3.Connection, broker) -> int:
    pending = db.execute(
        "SELECT position, event_id, type, payload FROM outbox "
        "WHERE published_at IS NULL ORDER BY position"
    ).fetchall()
    sent = 0
    for position, event_id, event_type, payload in pending:
        broker.send({"event_id": event_id, "type": event_type, **json.loads(payload)})
        with db:  # a crash before this commit means the event is sent again later
            db.execute(
                "UPDATE outbox SET published_at = datetime('now') WHERE position = ?", (position,)
            )
        sent += 1
    return sent`,
      explanation:
        "Executable as a module; the next two examples import it. position gives the publication order, event_id is unique and never regenerated, and published_at stays NULL until the broker has confirmed the event. If either INSERT fails, the with block rolls both back.",
    },
    {
      type: "text",
      content:
        "3. The publisher: send, then mark. publish_pending reads the pending rows in order and handles them one at a time: send to the broker, then mark the row published and commit. The order of those two steps decides the guarantee. Mark first and then send, and a failed or interrupted send leaves a row marked published that the broker never received: at most once, which means lost events. Send first and then mark, and a crash between them leaves a row the broker already has, which will be sent again: at least once, which means duplicates. Duplicates can be handled downstream; lost events can't. Three more rules: stop at the first failed send, so later events don't overtake an earlier one; commit each mark on its own, so one failure doesn't undo marks for events already delivered; and never hold a database transaction open while waiting on the network.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing

from outbox import SCHEMA, publish_pending, receive_observation


class FlakyBroker:
    def __init__(self):
        self.up = False
        self.received = []

    def send(self, message: dict) -> None:
        if not self.up:
            raise ConnectionError("broker restarting")
        self.received.append(message)


with closing(sqlite3.connect(":memory:")) as db:
    db.executescript(SCHEMA)
    broker = FlakyBroker()

    event_id = receive_observation(db, "KX-7", -12.5)
    try:
        publish_pending(db, broker)
    except ConnectionError:
        print("broker down; pending:", db.execute(
            "SELECT count(*) FROM outbox WHERE published_at IS NULL").fetchone()[0])   # 1

    broker.up = True                                  # the broker recovers
    print("sent:", publish_pending(db, broker))       # 1
    print("same id:", broker.received[0]["event_id"] == event_id)   # True
    print("sent again:", publish_pending(db, broker)) # 0`,
      explanation:
        "Executable, with outbox.py beside it. The broker outage only delays delivery: the event waits in the outbox and goes out, with its original event id, once the broker recovers. A second run finds nothing pending and sends nothing.",
    },
    {
      type: "text",
      content:
        "4. The crash nobody can order away. Suppose the broker accepts the event and the publisher is killed before its UPDATE commits. On restart the row still says unpublished, so the publisher sends it again. The broker now holds two copies of the same event, with the same event id. No arrangement of the publisher's steps prevents this: the publisher can't know whether a send that was interrupted reached the broker. The outbox turns lost events into possible duplicates, and the consumer, in The Echo That Arrived Twice, has to absorb them.",
    },
    {
      type: "text",
      content:
        "5. What at-least-once publication assumes. \"Every committed event is eventually published at least once\" holds only if all of these do. The event row commits in the same transaction as the change. A publisher keeps running and retrying until each send succeeds; \"eventually\" means you must notice when it stops, so watch the age of the oldest unpublished row. The broker acknowledges only what it has stored durably, so wait for its confirmation (publisher confirms, or acks=all) rather than sending and hoping. A failed send raises instead of being dropped silently. Event ids are stored once and never regenerated. Outbox rows are not deleted before they are published. And consumers accept duplicates, and reordering too unless something guarantees order.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "The outbox guarantees that a committed change is not forgotten. It does not guarantee that the event is delivered exactly once, or quickly, or that anyone acts on it. Duplicates are normal, and delivery lag is unbounded while the publisher or broker is down.",
    },
    {
      type: "text",
      content:
        "6. One publisher, and what changes in production. This lesson's relay assumes a single publisher process. Start two against the same table and both can read the same pending row and send it, and a slow one can deliver an older event after a newer one. Production systems either elect one active publisher with a lease (with fencing, as in The Expiring Claim), or let publishers claim rows, for example with SELECT ... FOR UPDATE SKIP LOCKED in PostgreSQL, which gives up a single global order. Usually only per-entity order matters, so events carry a partition key. Other concerns: a poison event that always fails blocks everything behind it unless it is parked after a retry limit; the outbox grows until published rows are archived or deleted after a retention period; polling adds latency, and log-based change data capture (reading the database's write-ahead log, as Debezium does) can replace the poller. None of that is needed to learn the pattern, and none of it removes the need for idempotent consumers.",
    },
    {
      type: "text",
      content:
        "7. Testing without a broker. Every promise above can be checked deterministically with an in-memory fake broker and a connection that fails on cue. Producer rollback: make the outbox INSERT fail and check that the observation rolled back too. Outage and order: refuse one send in the middle and check that earlier events stay marked, later ones wait, and a retry sends exactly the rest. Crash after acceptance: let the broker take the event, fail the UPDATE that marks it, and check that the restarted publisher sends the same event id again. A real broker in a container adds confidence about configuration, but these tests decide correctness, and they run in milliseconds.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest

from outbox import SCHEMA, publish_pending, receive_observation   # sections 3 and 4


class RecordingBroker:
    def __init__(self, refuse_call=None):
        self.calls = 0
        self.refuse_call = refuse_call
        self.received = []

    def send(self, message: dict) -> None:
        self.calls += 1
        if self.calls == self.refuse_call:
            raise ConnectionError("broker unavailable")
        self.received.append(message["event_id"])


def failing_on(predicate):
    """A Connection class whose execute raises when predicate(sql) is true."""

    class Failing(sqlite3.Connection):
        def execute(self, sql, parameters=()):
            if predicate(sql):
                raise sqlite3.OperationalError("injected failure")
            return super().execute(sql, parameters)

    return Failing


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "station.db"
    setup = sqlite3.connect(path)
    setup.executescript(SCHEMA)
    setup.close()
    return path


@pytest.fixture
def db(db_path):
    connection = sqlite3.connect(db_path)
    yield connection
    connection.close()


def pending(db):
    return [r[0] for r in db.execute(
        "SELECT event_id FROM outbox WHERE published_at IS NULL ORDER BY position")]


def test_producer_rollback_leaves_neither(db_path, db):
    broken = sqlite3.connect(db_path, factory=failing_on(lambda sql: "INTO outbox" in sql))
    with pytest.raises(sqlite3.OperationalError):
        receive_observation(broken, "KX-7", -12.5)
    broken.close()
    assert db.execute("SELECT count(*) FROM observations").fetchone() == (0,)
    assert db.execute("SELECT count(*) FROM outbox").fetchone() == (0,)


def test_refused_send_keeps_order(db):
    ids = [receive_observation(db, "KX-7", -12.0) for _ in range(3)]
    broker = RecordingBroker(refuse_call=2)
    with pytest.raises(ConnectionError):
        publish_pending(db, broker)
    assert broker.received == ids[:1] and pending(db) == ids[1:]
    assert publish_pending(db, broker) == 2
    assert broker.received == ids               # nothing skipped, nothing repeated


def test_crash_after_broker_accepted(db_path, db):
    event_id = receive_observation(db, "KX-7", -12.5)
    broker = RecordingBroker()
    crashing = sqlite3.connect(db_path, factory=failing_on(lambda sql: sql.startswith("UPDATE")))
    with pytest.raises(sqlite3.OperationalError):
        publish_pending(crashing, broker)        # sent, then "killed" before marking
    crashing.close()
    assert broker.received == [event_id] and pending(db) == [event_id]

    publish_pending(db, broker)                  # the restarted publisher
    assert broker.received == [event_id, event_id]   # at least once, same id
    assert pending(db) == []`,
      explanation:
        "Executable with pytest, with outbox.py beside it. failing_on overrides Connection.execute, which is what the outbox functions call. The crash test fails the mark with an OperationalError, which has the same effect as the process dying at that line: the broker has the event and the outbox doesn't know.",
    },
    {
      type: "text",
      content:
        "8. Debrief. Committing and then publishing is a dual write, and either order can leave the database and the broker disagreeing. The outbox writes the event in the same transaction as the change, and a publisher sends pending events in order, marking each only after the broker confirms it. That gives eventual, at-least-once publication, under assumptions worth writing down: a running, monitored publisher, durable broker acknowledgements, stable event ids and kept rows. A crash between send and mark always produces a duplicate with the same id. The Echo That Arrived Twice builds the consumer that makes those duplicates harmless.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Why not publish the event straight after the commit and retry while the broker is down? Because the retry lives only in the process's memory: a crash, a deploy or a timeout between the commit and a successful publish loses the event for good, and publishing before the commit can announce a change that then rolls back. Write the event to an outbox in the same transaction, let a publisher send it and mark it only after the broker confirms, and accept that a crash between the send and the mark resends it with the same id.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: If a promise to another system matters, write it down in the same transaction as the change that created it, and keep it until it is kept.",
    },
  ],
  simulationId: "sim-transactional-outbox",
  quizId: "quiz-transactional-outbox",
  tags: ["transactional-outbox", "event-driven", "sqlite", "transactions", "testing"],
  published: true,
  version: 1,
});
