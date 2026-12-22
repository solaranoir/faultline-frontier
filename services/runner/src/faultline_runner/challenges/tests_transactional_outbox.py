"""Grading tests for challenge-transactional-outbox. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
The broker is an in-memory fake whose failures the tests control, so every
failure happens at a known point.
"""

import json
import sqlite3

import pytest
from solution import publish_pending, record_observation

SCHEMA = """
CREATE TABLE observations (
    id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL
);
CREATE TABLE outbox (
    position INTEGER PRIMARY KEY,
    event_id TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    published_at TEXT
);
"""


class FakeBroker:
    """Accepts messages while up. fail_on_call=n refuses the n-th send (1-based)."""

    def __init__(self, conn=None, up=True, fail_on_call=None):
        self.conn = conn
        self.up = up
        self.fail_on_call = fail_on_call
        self.calls = 0
        self.received = []
        self.sent_inside_transaction = False

    def send(self, message):
        self.calls += 1
        if self.conn is not None and self.conn.in_transaction:
            self.sent_inside_transaction = True
        if not self.up or self.calls == self.fail_on_call:
            raise ConnectionError("broker unavailable")
        self.received.append(dict(message))


def intercepting(before=None):
    """A Connection class that calls before(sql) ahead of every statement,
    whether the code uses conn.execute or conn.cursor().execute."""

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


def is_write(sql):
    return sql.lstrip().upper().startswith(("INSERT", "UPDATE", "DELETE", "REPLACE"))


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "station.db"
    setup = sqlite3.connect(path)
    try:
        setup.executescript(SCHEMA)
        setup.commit()
    finally:
        setup.close()
    return path


@pytest.fixture
def conn(db_path):
    connection = sqlite3.connect(db_path, timeout=2)
    yield connection
    connection.close()


def rows(db_path, sql):
    check = sqlite3.connect(db_path)
    try:
        return check.execute(sql).fetchall()
    finally:
        check.close()


def pending(db_path):
    return [
        r[0]
        for r in rows(
            db_path, "SELECT event_id FROM outbox WHERE published_at IS NULL ORDER BY position"
        )
    ]


def test_ob_record_writes_both(conn, db_path):
    event_id = record_observation(conn, "KX-7", -12.5)
    assert not conn.in_transaction, "no transaction is left open"
    assert rows(db_path, "SELECT id, station, signal_db FROM observations") == [(1, "KX-7", -12.5)]
    outbox = rows(db_path, "SELECT event_id, type, payload, published_at FROM outbox")
    assert len(outbox) == 1
    stored_id, event_type, payload, published_at = outbox[0]
    assert stored_id == event_id and isinstance(event_id, str) and event_id
    assert event_type == "ObservationReceived"
    assert published_at is None, "a new event is unpublished"
    assert json.loads(payload) == {"observation_id": 1, "station": "KX-7", "signal_db": -12.5}


def test_ob_producer_rolls_back_together(db_path):
    writes = []

    def fail_second_write(sql):
        if is_write(sql):
            writes.append(sql)
            if len(writes) == 2:
                raise sqlite3.OperationalError("disk I/O error (injected)")

    connection = sqlite3.connect(db_path, timeout=2, factory=intercepting(before=fail_second_write))
    try:
        with pytest.raises(sqlite3.OperationalError):
            record_observation(connection, "KX-7", -12.5)
        assert not connection.in_transaction, "the failed write is rolled back"
    finally:
        connection.close()
    assert rows(db_path, "SELECT count(*) FROM observations") == [(0,)], (
        "no observation without its event"
    )
    assert rows(db_path, "SELECT count(*) FROM outbox") == [(0,)], (
        "no event without its observation"
    )


def test_ob_publish_sends_in_order_and_marks(conn, db_path):
    ids = [
        record_observation(conn, station, -10.0 - n) for n, station in enumerate(["A", "B", "C"])
    ]
    broker = FakeBroker(conn)
    assert publish_pending(conn, broker) == 3
    assert [m["event_id"] for m in broker.received] == ids, (
        "events go out in the order they were written"
    )
    first = broker.received[0]
    assert first["type"] == "ObservationReceived"
    assert (first["observation_id"], first["station"], first["signal_db"]) == (1, "A", -10.0)
    assert pending(db_path) == [], "every sent event is marked published"
    assert publish_pending(conn, broker) == 0, "nothing is sent twice when nothing failed"
    assert len(broker.received) == 3
    assert not conn.in_transaction


def test_ob_broker_outage_keeps_events(conn, db_path):
    ids = [record_observation(conn, s, -11.0) for s in ("A", "B")]
    broker = FakeBroker(conn, up=False)
    with pytest.raises(ConnectionError):
        publish_pending(conn, broker)
    assert pending(db_path) == ids, "an outage marks nothing"
    assert rows(db_path, "SELECT count(*) FROM observations") == [(2,)], (
        "the observations stay committed"
    )
    assert not conn.in_transaction

    broker.up = True  # the broker recovers
    assert publish_pending(conn, broker) == 2
    assert [m["event_id"] for m in broker.received] == ids
    assert pending(db_path) == []


def test_ob_failure_midway_keeps_order(conn, db_path):
    ids = [record_observation(conn, s, -11.0) for s in ("A", "B", "C")]
    broker = FakeBroker(conn, fail_on_call=2)
    with pytest.raises(ConnectionError):
        publish_pending(conn, broker)
    assert [m["event_id"] for m in broker.received] == ids[:1]
    assert pending(db_path) == ids[1:], "the first event stays marked; the rest wait, in order"
    assert not broker.sent_inside_transaction, "the broker is never called inside a transaction"

    assert publish_pending(conn, broker) == 2
    assert [m["event_id"] for m in broker.received] == ids, "no event skipped, none repeated"
    assert not broker.sent_inside_transaction


def test_ob_crash_after_accept_resends_same_id(conn, db_path):
    event_id = record_observation(conn, "KX-7", -12.5)
    broker = FakeBroker()
    marks = []

    def crash_on_first_mark(sql):
        if sql.lstrip().upper().startswith("UPDATE"):
            marks.append(sql)
            if len(marks) == 1:
                raise sqlite3.OperationalError("publisher killed (injected)")

    crashing = sqlite3.connect(db_path, timeout=2, factory=intercepting(before=crash_on_first_mark))
    try:
        with pytest.raises(sqlite3.OperationalError):
            publish_pending(crashing, broker)
    finally:
        crashing.close()
    assert [m["event_id"] for m in broker.received] == [event_id], "the broker accepted it once"
    assert pending(db_path) == [event_id], "but the outbox never learned that"

    assert publish_pending(conn, broker) == 1  # the restarted publisher
    assert [m["event_id"] for m in broker.received] == [event_id, event_id], (
        "at-least-once: the event is delivered again, with the same event_id"
    )
    assert pending(db_path) == []


def test_ob_event_ids_are_stable_and_unique(conn, db_path):
    first = record_observation(conn, "A", -10.0)
    second = record_observation(conn, "A", -10.0)
    assert first != second, "two observations are two events, even with equal readings"
    stored = [r[0] for r in rows(db_path, "SELECT event_id FROM outbox ORDER BY position")]
    assert stored == [first, second], "the id is chosen once, at write time, and stored"
    broker = FakeBroker(fail_on_call=1)
    with pytest.raises(ConnectionError):
        publish_pending(conn, broker)
    publish_pending(conn, broker)
    assert [m["event_id"] for m in broker.received] == [first, second]
