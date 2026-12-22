"""Grading tests for challenge-replay-safe-consumers. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Every database is a real SQLite file under pytest's tmp_path, so separate
connections behave as separate consumers would.
"""

import contextlib
import sqlite3
import threading

import pytest
from solution import handle_observation_received

SCHEMA = """
CREATE TABLE processed_events (
    event_id TEXT PRIMARY KEY, observation_id INTEGER NOT NULL, outcome TEXT NOT NULL
);
CREATE TABLE counted_observations (observation_id INTEGER PRIMARY KEY);
CREATE TABLE station_tallies (
    station TEXT PRIMARY KEY CHECK (length(station) > 0),
    observations INTEGER NOT NULL
);
"""


def event(event_id="evt-1", observation_id=1, station="KX-7"):
    return {
        "event_id": event_id,
        "type": "ObservationReceived",
        "observation_id": observation_id,
        "station": station,
        "signal_db": -12.5,
    }


def intercepting(before=None, after=None):
    """A Connection class that calls before(sql) and after(sql) around every
    statement, whether the code uses conn.execute or conn.cursor().execute."""

    class Cursor(sqlite3.Cursor):
        def execute(self, sql, parameters=()):
            if before:
                before(sql)
            result = super().execute(sql, parameters)
            if after:
                after(sql)
            return result

    class Connection(sqlite3.Connection):
        def cursor(self, factory=Cursor):
            return super().cursor(factory)

        def execute(self, sql, parameters=()):
            return self.cursor().execute(sql, parameters)

    return Connection


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "tallies.db"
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


def snapshot(db_path):
    check = sqlite3.connect(db_path)
    try:
        return {
            "tallies": dict(check.execute("SELECT station, observations FROM station_tallies")),
            "counted": [
                r[0]
                for r in check.execute("SELECT observation_id FROM counted_observations ORDER BY 1")
            ],
            "markers": dict(check.execute("SELECT event_id, outcome FROM processed_events")),
        }
    finally:
        check.close()


def test_rc_first_delivery_applies(conn, db_path):
    assert handle_observation_received(conn, event()) == "applied"
    assert not conn.in_transaction, "the effect is committed before the function returns"
    assert snapshot(db_path) == {
        "tallies": {"KX-7": 1},
        "counted": [1],
        "markers": {"evt-1": "applied"},
    }
    assert handle_observation_received(conn, event("evt-2", 2)) == "applied"
    assert snapshot(db_path)["tallies"] == {"KX-7": 2}


def test_rc_redelivery_is_a_duplicate(conn, db_path):
    results = [handle_observation_received(conn, event()) for _ in range(3)]
    assert results == ["applied", "duplicate", "duplicate"]
    assert snapshot(db_path)["tallies"] == {"KX-7": 1}, "three deliveries, one effect"
    assert not conn.in_transaction


def test_rc_new_event_id_same_observation(conn, db_path):
    assert handle_observation_received(conn, event("evt-1", 1)) == "applied"
    assert handle_observation_received(conn, event("evt-9", 1)) == "already_counted"
    state = snapshot(db_path)
    assert state["tallies"] == {"KX-7": 1}, "the same observation is counted once"
    assert state["markers"] == {"evt-1": "applied", "evt-9": "already_counted"}, (
        "the second event id is recorded, with what happened to it"
    )
    assert handle_observation_received(conn, event("evt-9", 1)) == "duplicate", (
        "a redelivery of the second event is now a plain duplicate"
    )
    assert not conn.in_transaction


def test_rc_other_errors_are_not_duplicates(conn, db_path):
    with pytest.raises(sqlite3.IntegrityError):
        handle_observation_received(conn, event("evt-bad", 5, station=""))
    assert not conn.in_transaction
    assert snapshot(db_path) == {"tallies": {}, "counted": [], "markers": {}}, (
        "a failed delivery keeps no marker, so it is not mistaken for done"
    )


def test_rc_failure_rolls_back_for_redelivery(db_path):
    tally_writes = []

    def fail_first_tally_write(sql):
        if "station_tallies" in sql and sql.lstrip().upper().startswith(("INSERT", "UPDATE")):
            tally_writes.append(sql)
            if len(tally_writes) == 1:
                raise sqlite3.OperationalError("disk I/O error (injected)")

    failing = sqlite3.connect(
        db_path, timeout=2, factory=intercepting(before=fail_first_tally_write)
    )
    try:
        with pytest.raises(sqlite3.OperationalError):
            handle_observation_received(failing, event())
        assert not failing.in_transaction
    finally:
        failing.close()
    assert snapshot(db_path) == {"tallies": {}, "counted": [], "markers": {}}, (
        "marker, identity and tally roll back together, so the broker can redeliver"
    )

    retry = sqlite3.connect(db_path, timeout=2)
    try:
        assert handle_observation_received(retry, event()) == "applied"
    finally:
        retry.close()
    assert snapshot(db_path)["tallies"] == {"KX-7": 1}


def test_rc_concurrent_redelivery_counts_once(db_path):
    # Each consumer is held after any SELECT until the other has also read,
    # so check-then-insert code sees "not processed" twice.
    gate = threading.Barrier(2, timeout=0.5)

    def hold_after_select(sql):
        if sql.lstrip().upper().startswith("SELECT"):
            with contextlib.suppress(threading.BrokenBarrierError):
                gate.wait()

    Gated = intercepting(after=hold_after_select)
    outcomes = []

    def consumer():
        connection = sqlite3.connect(db_path, timeout=3, factory=Gated)
        try:
            outcomes.append(handle_observation_received(connection, event()))
        except Exception as error:
            outcomes.append(f"error: {error!r}")
        finally:
            connection.close()

    threads = [threading.Thread(target=consumer, daemon=True) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(6)
    assert not any(t.is_alive() for t in threads), "a consumer never finished"
    assert sorted(outcomes) == ["applied", "duplicate"], outcomes
    assert snapshot(db_path)["tallies"] == {"KX-7": 1}
