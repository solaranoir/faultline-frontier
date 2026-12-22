import { LessonSchema } from "../../schemas/lesson";

/** Issue 329: the replay-safety section of Atomicity Has Boundaries, corrected and expanded. */
export const replaySafeConsumersLesson = LessonSchema.parse({
  id: "lesson-replay-safe-consumers",
  slug: "replay-safe-consumers",
  title: "The Echo That Arrived Twice: Replay-Safe Consumers",
  summary:
    "The weather desk counted one radio observation twice, and quietly dropped another it took for a duplicate. Tell event identity from business identity, detect duplicates precisely instead of catching every integrity error, decide what a new event for finished work means, and acknowledge only after the commit.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-replay-safe-consumers",
  estimatedMinutes: 35,
  learningObjectives: [
    "Tell event identity (has this delivery been handled?) from business identity (has this work been done?), and enforce each with its own unique key",
    "Detect duplicates with INSERT ... ON CONFLICT DO NOTHING and the row count, so other constraint failures still raise",
    "Define and test a policy for a new event id that describes an operation already completed",
    "Acknowledge a message only after its transaction commits, and explain what rollback, redelivery and deduplication retention mean for correctness",
    "State what a local transaction cannot protect, such as emails and calls to other services",
  ],
  prerequisites: [
    "The Dispatch That Never Left: Transactional Outboxes",
    "The Shipment That Arrived Twice",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The weather desk keeps a tally of observations per station, fed by ObservationReceived events from the ledger office's outbox. Since the outbox went in, two complaints have arrived. Station KX-7 is one reading over, because an event redelivered after a publisher crash was counted again. And a reading from QN-2 never appeared at all: its event had a blank station name, the insert failed a constraint, and the handler, which treated every integrity error as \"already seen\", acknowledged it and moved on. One echo was counted twice and one real signal was taken for an echo.",
    },
    {
      type: "text",
      content:
        "1. Two identities. The Shipment That Arrived Twice made a consumer idempotent with a processed-key table written in the same transaction as the effect. That answers one question: has this delivery been handled? Call it event identity, the event_id the outbox stored once and reused on every resend. It doesn't answer a second question: has this piece of work been done? Call that business identity, here the observation_id. They differ whenever the same work is published twice under different event ids: an operator replays a backfill, a producer bug writes two outbox rows, an upstream retry creates a second event. Deduplicating on event_id alone counts that observation twice. Give each identity its own unique key.",
    },
    {
      type: "code",
      language: "python",
      code: `SCHEMA = """
CREATE TABLE processed_events (
    event_id       TEXT PRIMARY KEY,     -- event identity: has this delivery been handled?
    observation_id INTEGER NOT NULL,
    outcome        TEXT NOT NULL,
    processed_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE counted_observations (
    observation_id INTEGER PRIMARY KEY   -- business identity: has this observation been counted?
);
CREATE TABLE station_tallies (
    station      TEXT PRIMARY KEY CHECK (length(station) > 0),
    observations INTEGER NOT NULL
);
"""`,
      explanation:
        "Executable as a module; the examples import it. processed_events answers the event question, counted_observations answers the business question, and the CHECK on station is an ordinary data rule that has nothing to do with duplicates.",
    },
    {
      type: "text",
      content:
        "2. Don't let every integrity error mean \"duplicate\". The original version of this consumer tried its inserts and caught sqlite3.IntegrityError as proof of a duplicate. But that exception covers every constraint: primary keys, unique keys, NOT NULL, CHECK and foreign keys. A malformed event that breaks a CHECK constraint is reported as a duplicate, acknowledged and lost forever. This is the QN-2 bug.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing

from schema import SCHEMA


def handle(db: sqlite3.Connection, event: dict) -> str:
    try:
        with db:
            db.execute("INSERT INTO processed_events (event_id, observation_id, outcome) "
                       "VALUES (?, ?, 'applied')", (event["event_id"], event["observation_id"]))
            db.execute("INSERT INTO counted_observations VALUES (?)", (event["observation_id"],))
            db.execute("INSERT INTO station_tallies VALUES (?, 1) "
                       "ON CONFLICT (station) DO UPDATE SET observations = observations + 1",
                       (event["station"],))
    except sqlite3.IntegrityError:
        return "duplicate"          # ...or so it assumes
    return "applied"


with closing(sqlite3.connect(":memory:")) as db:
    db.executescript(SCHEMA)
    print(handle(db, {"event_id": "e1", "observation_id": 1, "station": "KX-7"}))  # applied
    print(handle(db, {"event_id": "e1", "observation_id": 1, "station": "KX-7"}))  # duplicate: right
    print(handle(db, {"event_id": "e2", "observation_id": 2, "station": ""}))      # duplicate: wrong
    print(db.execute("SELECT count(*) FROM counted_observations").fetchone()[0])  # 1: observation 2 is gone`,
      explanation:
        "Executable. The third event is not a duplicate; it is invalid. Because the handler returned normally, the broker would consider it handled. Silent loss is worse than a visible failure, which at least ends up in a dead-letter queue for someone to look at.",
    },
    {
      type: "text",
      content:
        "3. Targeted duplicate detection. Ask the database the exact question instead. INSERT ... ON CONFLICT (event_id) DO NOTHING inserts one row for a new event and zero for a repeat, and the row count says which. Any other constraint failure still raises, so a bad event reaches the error handling it deserves. Do the same for the business key. Check the event first, so an exact redelivery changes nothing at all. Then check the observation, and only then apply the effect, all in one transaction. (PostgreSQL has the same ON CONFLICT clause; MySQL uses INSERT IGNORE, which is broader and also turns some other errors into warnings, so prefer a unique-key check there.)",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def handle_observation_received(db: sqlite3.Connection, event: dict) -> str:
    """Count one observation for its station. Commits before returning."""
    with db:  # marker, business identity and tally commit together, or roll back together
        marked = db.execute(
            "INSERT INTO processed_events (event_id, observation_id, outcome) "
            "VALUES (?, ?, 'applied') ON CONFLICT (event_id) DO NOTHING",
            (event["event_id"], event["observation_id"]),
        )
        if marked.rowcount == 0:
            return "duplicate"              # this event was handled before
        counted = db.execute(
            "INSERT INTO counted_observations (observation_id) VALUES (?) "
            "ON CONFLICT (observation_id) DO NOTHING",
            (event["observation_id"],),
        )
        if counted.rowcount == 0:           # a new event id for work already done
            db.execute(
                "UPDATE processed_events SET outcome = 'already_counted' WHERE event_id = ?",
                (event["event_id"],),
            )
            return "already_counted"
        db.execute(
            "INSERT INTO station_tallies (station, observations) VALUES (?, 1) "
            "ON CONFLICT (station) DO UPDATE SET observations = observations + 1",
            (event["station"],),
        )
    return "applied"`,
      explanation:
        "Executable as a module. Every path through the with block either commits all of its writes or, if anything raises, rolls all of them back, so a failed delivery never leaves a marker that would make its redelivery look like a duplicate.",
    },
    {
      type: "text",
      content:
        "4. A policy for a new event about finished work. When an event id is new but its observation was already counted, the consumer has to decide, and the decision should be written down and tested, not left to whichever exception happens to fire. Here the policy is: don't count again, record the new event id with the outcome already_counted, and return that outcome. Recording it means a redelivery of that second event is now a plain duplicate, and the record shows what happened for anyone investigating. Other systems choose differently: a payment processor may flag the second event for review, and an event that changes the observation's data might need to update it rather than be ignored. What matters is that the choice is explicit.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing

from consumer import handle_observation_received
from schema import SCHEMA

with closing(sqlite3.connect(":memory:")) as db:
    db.executescript(SCHEMA)
    first = {"event_id": "e1", "observation_id": 1, "station": "KX-7"}
    print(handle_observation_received(db, first))                         # applied
    print(handle_observation_received(db, first))                         # duplicate
    print(handle_observation_received(db, dict(first, event_id="e9")))    # already_counted
    try:
        handle_observation_received(db, {"event_id": "e2", "observation_id": 2, "station": ""})
    except sqlite3.IntegrityError as error:
        print("rejected:", error)                    # CHECK constraint failed: length(station) > 0
    print(db.execute("SELECT event_id, outcome FROM processed_events ORDER BY event_id").fetchall())
    # [('e1', 'applied'), ('e9', 'already_counted')]: e2 left nothing behind
    print(db.execute("SELECT * FROM station_tallies").fetchall())        # [('KX-7', 1)]`,
      explanation:
        "Executable, with schema.py and consumer.py beside it. The invalid event raises with its real reason, and leaves no marker behind, so once it is corrected it can still be processed.",
    },
    {
      type: "text",
      content:
        "5. When to acknowledge. A broker redelivers any message that isn't acknowledged, which is what makes delivery at-least-once. Acknowledge before handling and a crash loses the message: the broker thinks it is done and the database never saw it. Acknowledge after the transaction commits, and a crash at any point is safe. Before the commit, the transaction rolls back, nothing is kept, and the redelivery applies normally. After the commit but before the ack, the redelivery finds the marker and is a duplicate. Never acknowledge inside the transaction, before COMMIT: the commit can still fail.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing

from consumer import handle_observation_received
from schema import SCHEMA


class Queue:
    """A broker queue that redelivers any message that wasn't acknowledged."""

    def __init__(self, messages):
        self.unacked = list(messages)
        self.outcomes = []

    def run(self, handler, ack_first, crash_before=(), crash_after=()):
        crash_before, crash_after = set(crash_before), set(crash_after)
        while self.unacked:
            message = self.unacked[0]
            event_id = message["event_id"]
            if ack_first:
                self.unacked.pop(0)                     # acknowledged before the work is done
            try:
                if event_id in crash_before:
                    crash_before.discard(event_id)
                    raise RuntimeError("killed before commit")
                self.outcomes.append((event_id, handler(message)))
                if event_id in crash_after:
                    crash_after.discard(event_id)
                    raise RuntimeError("killed after commit, before ack")
            except RuntimeError:
                continue                                # the consumer restarts
            if not ack_first:
                self.unacked.pop(0)                     # acknowledged after the commit


def run(ack_first):
    with closing(sqlite3.connect(":memory:")) as db:
        db.executescript(SCHEMA)
        queue = Queue({"event_id": f"e{n}", "observation_id": n, "station": "KX-7"} for n in (1, 2, 3))
        queue.run(lambda m: handle_observation_received(db, m), ack_first,
                  crash_before={"e2"}, crash_after={"e3"})
        count = db.execute("SELECT observations FROM station_tallies").fetchone()[0]
        return count, queue.outcomes


print("ack first:", run(ack_first=True))
# (2, [('e1', 'applied'), ('e3', 'applied')]): e2 was acknowledged, then lost
print("ack after commit:", run(ack_first=False))
# (3, [('e1', 'applied'), ('e2', 'applied'), ('e3', 'applied'), ('e3', 'duplicate')])`,
      explanation:
        "Executable, with schema.py and consumer.py beside it. The same two crashes hit both runs: e2 is killed before its commit, e3 after its commit and before its acknowledgement. Acknowledging first loses e2. Acknowledging after the commit gets e2 redelivered and applied, and e3 redelivered and recognized.",
    },
    {
      type: "text",
      content:
        "6. How long to remember, and what a transaction can't cover. processed_events grows with every event. Keep each marker at least as long as a copy of that event could still arrive: the broker's longest redelivery window, plus any period over which you might replay history. Pruning older markers is safe only because counted_observations, the business record, is kept for good; it is what still stops a very late replay from counting twice. Finally, the guarantee ends at the database. If the handler also sends an email or calls another service, a redelivery repeats that call, and rolling back doesn't unsend it. Give the call its own idempotency key that the other side honours, or record it in an outbox of the consumer's own and send it from there.",
    },
    {
      type: "code",
      language: "sql",
      code: `-- Markers older than the redelivery and replay window can go.
DELETE FROM processed_events WHERE processed_at < datetime('now', '-14 days');
-- counted_observations stays: it is the business record, not a cache.`,
      explanation:
        "Illustrative. Fourteen days stands for whatever your broker's retention and replay policy allows. Run it as a scheduled job, not inside the consumer's transaction.",
    },
    {
      type: "text",
      content:
        "7. Testing. Four tests pin the behaviour down. Deliver the same event twice and assert one effect. Deliver a new event id for a counted observation and assert the policy outcome, and that its redelivery is then a plain duplicate. Deliver a malformed event and assert that it raises and keeps nothing. Make the effect's write fail, then redeliver, and assert that the rollback left nothing and the redelivery applied exactly once. The Shipment That Arrived Twice showed the concurrent case, two consumers receiving the same message at once; ON CONFLICT handles that too, because the database serializes the two inserts.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest

from consumer import handle_observation_received
from schema import SCHEMA


def event(event_id="e1", observation_id=1, station="KX-7"):
    return {"event_id": event_id, "observation_id": observation_id, "station": station}


def failing_on(fragment):
    """A Connection class whose execute raises once a statement contains fragment."""

    class Failing(sqlite3.Connection):
        def execute(self, sql, parameters=()):
            if fragment in sql:
                raise sqlite3.OperationalError("injected failure")
            return super().execute(sql, parameters)

    return Failing


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "tallies.db"
    setup = sqlite3.connect(path)
    setup.executescript(SCHEMA)
    setup.close()
    return path


@pytest.fixture
def db(db_path):
    connection = sqlite3.connect(db_path)
    yield connection
    connection.close()


def tallies(db):
    return dict(db.execute("SELECT station, observations FROM station_tallies"))


def test_same_event_twice_counts_once(db):
    assert [handle_observation_received(db, event()) for _ in range(2)] == ["applied", "duplicate"]
    assert tallies(db) == {"KX-7": 1}


def test_new_event_id_for_counted_observation(db):
    handle_observation_received(db, event("e1"))
    assert handle_observation_received(db, event("e9")) == "already_counted"
    assert handle_observation_received(db, event("e9")) == "duplicate"
    assert tallies(db) == {"KX-7": 1}


def test_malformed_event_is_not_a_duplicate(db):
    with pytest.raises(sqlite3.IntegrityError):
        handle_observation_received(db, event(station=""))
    assert db.execute("SELECT count(*) FROM processed_events").fetchone() == (0,)


def test_failed_effect_rolls_back_and_redelivery_applies(db_path, db):
    broken = sqlite3.connect(db_path, factory=failing_on("station_tallies"))
    with pytest.raises(sqlite3.OperationalError):
        handle_observation_received(broken, event())   # not acknowledged
    broken.close()
    assert db.execute("SELECT count(*) FROM processed_events").fetchone() == (0,)
    assert handle_observation_received(db, event()) == "applied"   # the redelivery
    assert tallies(db) == {"KX-7": 1}`,
      explanation:
        "Executable with pytest, with schema.py and consumer.py beside it. failing_on overrides Connection.execute to fail the tally write, which stands in for any failure after the marker was inserted but before the commit.",
    },
    {
      type: "text",
      content:
        "8. Debrief. At-least-once delivery means every consumer sees duplicates. Deduplicate on the event id and on the business key, each with its own unique constraint, and detect repeats with ON CONFLICT DO NOTHING and the row count, so that real errors still raise. Decide and test what a new event for finished work means. Acknowledge after the commit, keep markers for as long as copies can arrive, and remember that effects outside the database need their own protection. Different Signals, Different Routes turns to the Python side of an ingestion pipeline: handling values that arrive as many different types.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Your consumer deduplicates on event id, but customers still see some orders processed twice. Why? The same order was published twice under different event ids, for example by a replay or an upstream retry, so event-id deduplication saw two new events. Add a unique key on the business identity (the order id) in the same transaction, detect conflicts on it specifically, and define what a second event for a completed order means. Also check that you acknowledge only after commit and that any outside calls are idempotent.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A duplicate is a fact you detect, not an exception you assume. Ask the database the exact question, once for the delivery and once for the work.",
    },
  ],
  simulationId: "sim-replay-safe-consumers",
  quizId: "quiz-replay-safe-consumers",
  tags: ["idempotency", "event-driven", "sqlite", "transactions", "testing"],
  published: true,
  version: 1,
});
