"""Grading tests for challenge-phantom-commit. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import sqlite3
import tempfile
import threading
import time
from pathlib import Path

import pytest
from solution import KeyReused, OrderService

SCHEMA = """
CREATE TABLE orders (
    order_id TEXT PRIMARY KEY, customer TEXT NOT NULL, item TEXT NOT NULL,
    quantity INTEGER NOT NULL
);
CREATE TABLE idempotency (key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, order_id TEXT NOT NULL);
CREATE TABLE outbox (
    event_id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, type TEXT NOT NULL
);
"""

ORDER = {"customer": "ada", "item": "antenna-kit", "quantity": 1}


class SlowReads(sqlite3.Connection):
    """Pauses after each SELECT, widening any gap between a check and a write."""

    def execute(self, sql, *args):
        cursor = super().execute(sql, *args)
        if sql.lstrip().upper().startswith("SELECT"):
            time.sleep(0.002)
        return cursor


class FailsOnOutbox(SlowReads):
    """The database fails while writing the outbox row, before the commit."""

    def execute(self, sql, *args):
        if "outbox" in sql.lower() and sql.lstrip().upper().startswith("INSERT"):
            raise sqlite3.OperationalError("disk I/O error (injected)")
        return super().execute(sql, *args)


def make_db() -> Path:
    path = Path(tempfile.mkdtemp()) / "orders.db"
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    db.close()
    return path


def service(path: Path, factory=SlowReads) -> OrderService:
    def connect():
        return sqlite3.connect(path, isolation_level=None, timeout=5, factory=factory)

    return OrderService(connect)


def counts(path: Path) -> tuple[int, int, int]:
    db = sqlite3.connect(path)
    try:
        return tuple(
            db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]  # noqa: S608
            for table in ("orders", "idempotency", "outbox")
        )
    finally:
        db.close()


def run_together(count: int, work) -> list:
    barrier = threading.Barrier(count)
    results: list = [None] * count

    def runner(index: int) -> None:
        barrier.wait()
        try:
            results[index] = work(index)
        except Exception as exc:  # report, do not hide
            results[index] = exc

    threads = [threading.Thread(target=runner, args=(i,)) for i in range(count)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return results


def test_phantom_commit_one_order():
    path = make_db()
    orders = service(path)
    first = orders.create_order("key-1", ORDER)
    assert first["status"] == "created"
    retry = orders.create_order("key-1", dict(ORDER))
    assert retry == {"order_id": first["order_id"], "status": "replayed"}
    assert counts(path) == (1, 1, 1), "one order, one key, one event"


def test_phantom_commit_lost_response_discoverable():
    path = make_db()
    orders = service(path)
    orders.create_order("key-1", ORDER)  # committed, but the response never arrives
    found = orders.find_by_key("key-1")
    assert found is not None, "a committed order must be discoverable by its key"
    assert found["customer"] == "ada" and found["item"] == "antenna-kit"
    assert found["quantity"] == 1
    assert orders.create_order("key-1", ORDER)["order_id"] == found["order_id"]
    assert orders.find_by_key("never-used") is None


def test_phantom_commit_key_reuse_rejected():
    path = make_db()
    orders = service(path)
    first = orders.create_order("key-1", ORDER)
    with pytest.raises(KeyReused):
        orders.create_order("key-1", {**ORDER, "quantity": 5})
    reordered = {"quantity": 1, "item": "antenna-kit", "customer": "ada"}
    again = orders.create_order("key-1", reordered)
    assert again["order_id"] == first["order_id"], "key order in the payload does not matter"
    assert counts(path) == (1, 1, 1)
    assert orders.find_by_key("key-1")["quantity"] == 1


def test_phantom_commit_failure_before_commit():
    path = make_db()
    with pytest.raises(sqlite3.OperationalError):
        service(path, FailsOnOutbox).create_order("key-1", ORDER)
    assert counts(path) == (0, 0, 0), "a failed request must leave no order and no key"
    created = service(path).create_order("key-1", ORDER)
    assert created["status"] == "created", "the retry can still create the order"
    assert counts(path) == (1, 1, 1)


def test_phantom_commit_outbox_in_transaction():
    path = make_db()
    orders = service(path)
    a = orders.create_order("key-a", ORDER)
    b = orders.create_order("key-b", {**ORDER, "customer": "grace"})
    orders.create_order("key-a", ORDER)
    db = sqlite3.connect(path)
    events = db.execute("SELECT order_id, type FROM outbox ORDER BY event_id").fetchall()
    db.close()
    assert events == [(a["order_id"], "order_created"), (b["order_id"], "order_created")]


def test_phantom_commit_concurrent_retries():
    path = make_db()
    orders = service(path)
    results = run_together(10, lambda i: orders.create_order("key-1", ORDER))
    errors = [r for r in results if isinstance(r, Exception)]
    assert not errors, f"create_order raised: {errors[0]!r}"
    assert len({r["order_id"] for r in results}) == 1, "every retry sees the same order"
    assert [r["status"] for r in results].count("created") == 1
    assert counts(path) == (1, 1, 1)

    payloads = [{**ORDER, "quantity": q} for q in range(1, 7)]
    results = run_together(6, lambda i: orders.create_order("key-2", payloads[i]))
    created = [r for r in results if isinstance(r, dict)]
    rejected = [r for r in results if isinstance(r, KeyReused)]
    assert len(created) == 1 and len(rejected) == 5, f"one winner, five rejected: {results}"
    assert counts(path) == (2, 2, 2)
