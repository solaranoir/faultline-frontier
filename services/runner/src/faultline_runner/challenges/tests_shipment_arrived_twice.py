"""Grading tests for challenge-shipment-arrived-twice. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.

Every check of the outcome reads through a separate connection, so it sees
only what was really committed. The concurrent test pauses each delivery
right after its first SELECT until the other has read too (or half a second
passes), so a check-then-insert handler applies the event twice.
"""

import sqlite3
import threading

import pytest
from solution import handle_shipment

PAUSE = 0.5


class PausingConnection:
    def __init__(self, conn, barrier):
        self._conn, self._barrier, self._paused = conn, barrier, False

    def _after(self, sql):
        if not self._paused and sql.lstrip().upper().startswith("SELECT"):
            self._paused = True
            try:
                self._barrier.wait(timeout=PAUSE)
            except threading.BrokenBarrierError:
                pass

    def execute(self, sql, params=()):
        cursor = self._conn.execute(sql, params)
        self._after(sql)
        return cursor

    def cursor(self):
        return PausingCursor(self, self._conn.cursor())

    def __enter__(self):
        self._conn.__enter__()
        return self

    def __exit__(self, *exc):
        return self._conn.__exit__(*exc)

    def __getattr__(self, name):
        return getattr(self._conn, name)


class PausingCursor:
    def __init__(self, owner, cursor):
        self._owner, self._cursor = owner, cursor

    def execute(self, sql, params=()):
        self._cursor.execute(sql, params)
        self._owner._after(sql)
        return self

    def __getattr__(self, name):
        return getattr(self._cursor, name)

    def __iter__(self):
        return iter(self._cursor)


@pytest.fixture
def db(tmp_path):
    path = tmp_path / "depot.db"
    conn = sqlite3.connect(path)
    conn.executescript(
        """
        CREATE TABLE stock (outpost TEXT PRIMARY KEY, crates INTEGER NOT NULL,
                            capacity INTEGER NOT NULL, CHECK (crates <= capacity));
        CREATE TABLE processed_events (event_id TEXT PRIMARY KEY);
        INSERT INTO stock VALUES ('sage', 20, 100), ('mesa', 0, 100);
        """
    )
    conn.commit()
    yield path, conn
    conn.close()


def committed(path):
    other = sqlite3.connect(path)
    stock = dict(other.execute("SELECT outpost, crates FROM stock"))
    events = sorted(row[0] for row in other.execute("SELECT event_id FROM processed_events"))
    other.close()
    return stock, events


def event(event_id, outpost="sage", crates=5):
    return {"event_id": event_id, "outpost": outpost, "crates": crates}


def test_shipment_new_event_applied(db):
    path, conn = db
    assert handle_shipment(conn, event("S-118")) is True
    assert committed(path) == ({"sage": 25, "mesa": 0}, ["S-118"])


def test_shipment_redelivery_ignored(db):
    path, conn = db
    assert handle_shipment(conn, event("S-118")) is True
    # The worker crashed before acknowledging: the broker delivers it again.
    assert handle_shipment(conn, event("S-118")) is False
    assert handle_shipment(conn, event("S-118")) is False
    assert committed(path) == ({"sage": 25, "mesa": 0}, ["S-118"])


def test_shipment_distinct_events_both_apply(db):
    path, conn = db
    assert handle_shipment(conn, event("S-118")) is True
    assert handle_shipment(conn, event("S-119")) is True
    assert handle_shipment(conn, event("S-120", outpost="mesa", crates=3)) is True
    assert committed(path) == ({"sage": 30, "mesa": 3}, ["S-118", "S-119", "S-120"])


def test_shipment_failure_rolls_back(db):
    path, conn = db
    with pytest.raises(sqlite3.IntegrityError):
        handle_shipment(conn, event("S-200", crates=500))  # over capacity
    with pytest.raises(KeyError):
        handle_shipment(conn, event("S-201", outpost="nowhere"))
    # A later success on the same connection must not commit leftovers.
    assert handle_shipment(conn, event("S-202")) is True
    assert committed(path) == ({"sage": 25, "mesa": 0}, ["S-202"])
    # The failed event can still be applied once it is valid.
    assert handle_shipment(conn, event("S-200", crates=10)) is True
    assert committed(path) == ({"sage": 35, "mesa": 0}, ["S-200", "S-202"])


def test_shipment_concurrent_duplicates_apply_once(db):
    path, _ = db
    barrier = threading.Barrier(2)
    results, errors = [], []

    def deliver():
        conn = sqlite3.connect(path, timeout=5)
        try:
            results.append(handle_shipment(PausingConnection(conn, barrier), event("S-300")))
        except Exception as error:
            errors.append(error)
        finally:
            conn.close()

    threads = [threading.Thread(target=deliver) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=4)
    assert not any(t.is_alive() for t in threads), "a delivery never finished"
    assert errors == [], "a duplicate delivery must return False, not raise"
    assert sorted(results) == [False, True]
    assert committed(path) == ({"sage": 25, "mesa": 0}, ["S-300"])
