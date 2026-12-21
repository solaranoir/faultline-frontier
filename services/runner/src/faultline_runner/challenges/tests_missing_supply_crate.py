"""Grading tests for challenge-missing-supply-crate. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.

The concurrency tests hand each order a connection wrapper that pauses the
order right after its first SELECT, until every order has read (or half a
second passes). A read-then-write purchase() then loses updates on every
run; an atomic one never pauses at all, or simply waits out the timeout.
"""

import sqlite3
import threading

import pytest
from solution import purchase

PAUSE = 0.5  # seconds an order waits for the others after its first SELECT


class PausingConnection:
    """Wraps a real connection; the first SELECT waits at a shared barrier."""

    def __init__(self, conn: sqlite3.Connection, barrier: threading.Barrier):
        self._conn = conn
        self._barrier = barrier
        self._paused = False

    def _after(self, sql: str) -> None:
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
    def __init__(self, owner: PausingConnection, cursor: sqlite3.Cursor):
        self._owner = owner
        self._cursor = cursor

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
    path = tmp_path / "inventory.db"
    conn = sqlite3.connect(path)
    conn.execute("CREATE TABLE inventory (item TEXT PRIMARY KEY, stock INTEGER NOT NULL)")
    conn.commit()
    yield path, conn
    conn.close()


def stock_of(conn, item="crate"):
    row = conn.execute("SELECT stock FROM inventory WHERE item = ?", (item,)).fetchone()
    return None if row is None else row[0]


def seed(conn, item, stock):
    conn.execute("INSERT INTO inventory VALUES (?, ?)", (item, stock))
    conn.commit()


def run_orders(path, count, qty=1):
    """Run count orders at once, each on its own pausing connection."""
    barrier = threading.Barrier(count)
    results, errors = [], []

    def order():
        conn = sqlite3.connect(path, timeout=5)
        try:
            results.append(purchase(PausingConnection(conn, barrier), "crate", qty))
        except Exception as error:  # reported below, so a crash isn't a hang
            errors.append(error)
        finally:
            conn.close()

    threads = [threading.Thread(target=order) for _ in range(count)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=4)
    assert not any(t.is_alive() for t in threads), "an order never finished"
    assert errors == []
    return results


def test_supply_crate_single_purchase(db):
    path, conn = db
    seed(conn, "crate", 10)
    other = sqlite3.connect(path)
    assert purchase(other, "crate") is True
    other.close()
    assert stock_of(conn) == 9, "the purchase must be committed"


def test_supply_crate_insufficient_stock(db):
    path, conn = db
    seed(conn, "crate", 1)
    assert purchase(conn, "crate", 2) is False
    assert stock_of(conn) == 1
    assert purchase(conn, "crate", 1) is True
    assert purchase(conn, "crate", 1) is False
    assert stock_of(conn) == 0


def test_supply_crate_invalid_quantity(db):
    path, conn = db
    seed(conn, "crate", 5)
    for qty in (0, -1):
        with pytest.raises(ValueError):
            purchase(conn, "crate", qty)
    assert stock_of(conn) == 5


def test_supply_crate_unknown_item(db):
    path, conn = db
    seed(conn, "crate", 5)
    with pytest.raises(KeyError):
        purchase(conn, "lantern")
    assert stock_of(conn) == 5


def test_supply_crate_two_orders_read_together(db):
    path, conn = db
    seed(conn, "crate", 10)
    results = run_orders(path, 2)
    assert results == [True, True]
    assert stock_of(conn) == 8, "10 - 2 successful purchases; an update was lost"


def test_supply_crate_last_crates(db):
    path, conn = db
    seed(conn, "crate", 3)
    results = run_orders(path, 6)
    assert sorted(results) == [False, False, False, True, True, True]
    assert stock_of(conn) == 0
