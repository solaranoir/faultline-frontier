"""Grading tests for challenge-observation-relay. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Producer and consumer have separate SQLite files, as separate services would.
The broker is an in-memory queue whose failures the tests schedule, so every
run takes the same path.
"""

import contextlib
import json
import math
import random
import sqlite3

import pytest
from solution import InvalidObservation, consume, publish_pending, receive_observation

PRODUCER = """
CREATE TABLE observations (
    id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL
);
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
"""


class QueueBroker:
    """Holds accepted messages until the consumer drains them.

    refuse: a set of send numbers (1-based) that raise ConnectionError.
    """

    def __init__(self, refuse=()):
        self.refuse = set(refuse)
        self.calls = 0
        self.queue = []

    def send(self, message):
        self.calls += 1
        if self.calls in self.refuse:
            raise ConnectionError("broker unavailable")
        self.queue.append(json.loads(json.dumps(message)))  # a copy, as if serialized

    def drain(self, conn, duplicate_every=0):
        outcomes = []
        for n, message in enumerate(self.queue, start=1):
            outcomes.append(consume(conn, dict(message)))
            if duplicate_every and n % duplicate_every == 0:
                outcomes.append(consume(conn, dict(message)))  # redelivered
        self.queue.clear()
        return outcomes


def intercepting(before=None):
    class Cursor(sqlite3.Cursor):
        def execute(self, sql, parameters=()):
            if before:
                before(sql)
            return super().execute(sql, parameters)

    class Connection(sqlite3.Connection):
        def cursor(self, factory=Cursor):
            return super().cursor(factory)

        def execute(self, sql, parameters=()):
            return self.cursor().execute(sql, parameters)

    return Connection


def make_db(path, schema):
    setup = sqlite3.connect(path)
    try:
        setup.executescript(schema)
        setup.commit()
    finally:
        setup.close()
    return path


@pytest.fixture
def paths(tmp_path):
    return make_db(tmp_path / "producer.db", PRODUCER), make_db(tmp_path / "consumer.db", CONSUMER)


@pytest.fixture
def producer(paths):
    connection = sqlite3.connect(paths[0], timeout=2)
    yield connection
    connection.close()


@pytest.fixture
def consumer(paths):
    connection = sqlite3.connect(paths[1], timeout=2)
    yield connection
    connection.close()


def query(path, sql):
    check = sqlite3.connect(path)
    try:
        return check.execute(sql).fetchall()
    finally:
        check.close()


def tallies(path):
    return dict(query(path, "SELECT station, observations FROM station_tallies"))


def pending(path):
    return [
        r[0]
        for r in query(
            path, "SELECT event_id FROM outbox WHERE published_at IS NULL ORDER BY position"
        )
    ]


def test_lab_happy_path(producer, consumer, paths):
    ids = [receive_observation(producer, s, -12.0) for s in ("  KX-7 ", "KX-7", "KX-9")]
    broker = QueueBroker()
    assert publish_pending(producer, broker) == 3
    assert broker.drain(consumer) == ["applied"] * 3
    assert tallies(paths[1]) == {"KX-7": 2, "KX-9": 1}, "station names are stored stripped"
    assert pending(paths[0]) == []
    assert len(set(ids)) == 3, "every observation gets its own event id"
    assert not producer.in_transaction and not consumer.in_transaction


INVALID = [
    ("", -10.0),
    ("   ", -10.0),
    (None, -10.0),
    ("KX-7", True),
    ("KX-7", "-10"),
    ("KX-7", None),
    ("KX-7", math.nan),
    ("KX-7", math.inf),
    ("KX-7", -200.5),
    ("KX-7", 50.1),
]


def test_lab_validation(producer, paths):
    for station, signal_db in INVALID:
        with pytest.raises(InvalidObservation):
            receive_observation(producer, station, signal_db)
    assert query(paths[0], "SELECT count(*) FROM observations") == [(0,)]
    assert query(paths[0], "SELECT count(*) FROM outbox") == [(0,)]


def test_lab_bounds_are_inclusive(producer, paths):
    receive_observation(producer, "KX-7", -200)
    receive_observation(producer, "KX-7", 50)
    assert query(paths[0], "SELECT count(*) FROM outbox") == [(2,)]


def test_lab_producer_is_atomic(paths):
    writes = []

    def fail_second_write(sql):
        if sql.lstrip().upper().startswith(("INSERT", "UPDATE")):
            writes.append(sql)
            if len(writes) == 2:
                raise sqlite3.OperationalError("disk I/O error (injected)")

    failing = sqlite3.connect(paths[0], timeout=2, factory=intercepting(before=fail_second_write))
    try:
        with pytest.raises(sqlite3.OperationalError):
            receive_observation(failing, "KX-7", -12.0)
        assert not failing.in_transaction
    finally:
        failing.close()
    assert query(paths[0], "SELECT count(*) FROM observations") == [(0,)]
    assert query(paths[0], "SELECT count(*) FROM outbox") == [(0,)]


def test_lab_outage_then_recovery(producer, consumer, paths):
    ids = [receive_observation(producer, "KX-7", -12.0) for _ in range(3)]
    broker = QueueBroker(refuse={2})
    with pytest.raises(ConnectionError):
        publish_pending(producer, broker)
    assert pending(paths[0]) == ids[1:], "everything from the refused event on waits, in order"
    assert publish_pending(producer, broker) == 2
    assert [m["event_id"] for m in broker.queue] == ids
    broker.drain(consumer)
    assert tallies(paths[1]) == {"KX-7": 3}


def test_lab_crash_after_accept_counts_once(producer, consumer, paths):
    event_id = receive_observation(producer, "KX-7", -12.0)
    broker = QueueBroker()
    marks = []

    def crash_on_first_mark(sql):
        if sql.lstrip().upper().startswith("UPDATE"):
            marks.append(sql)
            if len(marks) == 1:
                raise sqlite3.OperationalError("publisher killed (injected)")

    crashing = sqlite3.connect(
        paths[0], timeout=2, factory=intercepting(before=crash_on_first_mark)
    )
    try:
        with pytest.raises(sqlite3.OperationalError):
            publish_pending(crashing, broker)
    finally:
        crashing.close()
    assert publish_pending(producer, broker) == 1
    assert [m["event_id"] for m in broker.queue] == [event_id, event_id], "sent twice, same id"
    assert broker.drain(consumer) == ["applied", "duplicate"]
    assert tallies(paths[1]) == {"KX-7": 1}


def test_lab_republished_observation(producer, consumer, paths):
    receive_observation(producer, "KX-7", -12.0)
    broker = QueueBroker()
    publish_pending(producer, broker)
    original = broker.queue[0]
    replayed = dict(original, event_id="replayed-by-operator")
    assert consume(consumer, original) == "applied"
    assert consume(consumer, replayed) == "already_counted"
    assert consume(consumer, replayed) == "duplicate"
    assert tallies(paths[1]) == {"KX-7": 1}
    assert dict(query(paths[1], "SELECT event_id, outcome FROM processed_events")) == {
        original["event_id"]: "applied",
        "replayed-by-operator": "already_counted",
    }


def test_lab_consumer_failure_is_redelivered(producer, paths):
    receive_observation(producer, "KX-7", -12.0)
    broker = QueueBroker()
    publish_pending(producer, broker)
    message = broker.queue[0]
    tally_writes = []

    def fail_first_tally_write(sql):
        if "station_tallies" in sql:
            tally_writes.append(sql)
            if len(tally_writes) == 1:
                raise sqlite3.OperationalError("disk I/O error (injected)")

    failing = sqlite3.connect(
        paths[1], timeout=2, factory=intercepting(before=fail_first_tally_write)
    )
    try:
        with pytest.raises(sqlite3.OperationalError):
            consume(failing, dict(message))  # not acknowledged: the broker will redeliver
        assert consume(failing, dict(message)) == "applied"
    finally:
        failing.close()
    assert tallies(paths[1]) == {"KX-7": 1}


def test_lab_seeded_chaos_keeps_the_invariant(producer, consumer, paths):
    rng = random.Random(329)  # noqa: S311 - a fixed, reproducible failure schedule
    stations = ["KX-7", "KX-9", "QN-2"]
    expected = {}
    broker = QueueBroker(refuse={n for n in range(1, 80) if rng.random() < 0.25})
    for _round in range(6):
        for _ in range(5):
            station = rng.choice(stations)
            receive_observation(producer, station, rng.uniform(-150, 40))
            expected[station] = expected.get(station, 0) + 1
        for _ in range(3):
            with contextlib.suppress(ConnectionError):
                publish_pending(producer, broker)
        broker.drain(consumer, duplicate_every=3)
    while pending(paths[0]):
        with contextlib.suppress(ConnectionError):
            publish_pending(producer, broker)
    broker.drain(consumer, duplicate_every=2)
    assert tallies(paths[1]) == expected, "every observation is counted exactly once"
    assert query(paths[1], "SELECT count(*) FROM counted_observations") == [(30,)]
