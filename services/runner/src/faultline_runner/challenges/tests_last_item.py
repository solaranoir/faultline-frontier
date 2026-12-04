"""Grading tests for challenge-last-item. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import sqlite3
import tempfile
import threading
import time
from pathlib import Path

import pytest
from solution import InventoryService

SCHEMA = """
CREATE TABLE inventory (sku TEXT PRIMARY KEY, quantity INTEGER NOT NULL);
CREATE TABLE reservations (
    idempotency_key TEXT PRIMARY KEY,
    order_id TEXT NOT NULL UNIQUE,
    sku TEXT NOT NULL,
    status TEXT NOT NULL
);
"""


class SlowReads(sqlite3.Connection):
    """Pauses after each SELECT, widening any gap between a check and a write."""

    def execute(self, sql, *args):
        cursor = super().execute(sql, *args)
        if sql.lstrip().upper().startswith("SELECT"):
            time.sleep(0.002)
        return cursor


class FailsOnSecondWrite(SlowReads):
    """Simulates the database failing partway through a reservation."""

    writes = 0

    def execute(self, sql, *args):
        if not sql.lstrip().upper().startswith(("SELECT", "BEGIN", "COMMIT", "ROLLBACK")):
            FailsOnSecondWrite.writes += 1
            if FailsOnSecondWrite.writes == 2:
                raise sqlite3.OperationalError("disk I/O error (injected)")
        return super().execute(sql, *args)


def make_db(stock: int) -> Path:
    path = Path(tempfile.mkdtemp()) / "shop.db"
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    db.execute("INSERT INTO inventory VALUES ('antenna-kit', ?)", (stock,))
    db.commit()
    db.close()
    return path


def service(path: Path, factory=SlowReads) -> InventoryService:
    return InventoryService(
        lambda: sqlite3.connect(path, timeout=10, factory=factory, check_same_thread=False)
    )


def quantity(path: Path) -> int:
    with sqlite3.connect(path) as db:
        return db.execute("SELECT quantity FROM inventory").fetchone()[0]


def reservation_count(path: Path, status: str = "reserved") -> int:
    with sqlite3.connect(path) as db:
        return db.execute(
            "SELECT count(*) FROM reservations WHERE status = ?", (status,)
        ).fetchone()[0]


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


def test_last_item_one_winner():
    path = make_db(stock=1)
    shop = service(path)
    results = run_together(20, lambda i: shop.reserve("antenna-kit", f"order-{i}", f"key-{i}"))

    errors = [r for r in results if isinstance(r, Exception)]
    assert not errors, f"reserve raised: {errors[0]!r}"
    assert results.count(True) == 1, f"{results.count(True)} reservations for 1 unit"
    assert quantity(path) == 0, "stock must never go below zero"
    assert reservation_count(path) == 1


def test_last_item_out_of_stock():
    path = make_db(stock=0)
    shop = service(path)
    assert [shop.reserve("antenna-kit", f"o-{i}", f"k-{i}") for i in range(3)] == [False] * 3
    assert quantity(path) == 0
    assert reservation_count(path) == 0, "a rejected request must not record a reservation"


def test_last_item_idempotent_retry():
    path = make_db(stock=5)
    shop = service(path)
    assert shop.reserve("antenna-kit", "order-1", "key-1") is True
    assert shop.reserve("antenna-kit", "order-1", "key-1") is True, "a retry reports success"
    assert quantity(path) == 4, "a retry with the same key must not take a second unit"
    assert reservation_count(path) == 1


def test_last_item_failure_before_commit():
    path = make_db(stock=3)
    FailsOnSecondWrite.writes = 0
    shop = service(path, factory=FailsOnSecondWrite)
    with pytest.raises(sqlite3.Error):
        shop.reserve("antenna-kit", "order-1", "key-1")
    assert quantity(path) == 3, "the stock change must roll back with the failed reservation"
    assert reservation_count(path) == 0


def test_last_item_release_once():
    path = make_db(stock=1)
    shop = service(path)
    assert shop.reserve("antenna-kit", "order-1", "key-1") is True
    assert shop.release("order-1") is True
    assert shop.release("order-1") is False, "compensation must not run twice"
    assert shop.release("order-unknown") is False
    assert quantity(path) == 1
    assert reservation_count(path, "released") == 1


def test_last_item_concurrent_retries_and_releases():
    path = make_db(stock=5)
    shop = service(path)
    results = run_together(10, lambda i: shop.reserve("antenna-kit", "order-1", "key-1"))
    errors = [r for r in results if isinstance(r, Exception)]
    assert not errors, f"concurrent retries raised: {errors[0]!r}"
    assert results == [True] * 10, "every retry of a successful reservation reports success"
    assert quantity(path) == 4, "ten concurrent retries must take exactly one unit"

    released = run_together(10, lambda i: shop.release("order-1"))
    errors = [r for r in released if isinstance(r, Exception)]
    assert not errors, f"concurrent releases raised: {errors[0]!r}"
    assert released.count(True) == 1, "exactly one compensation may succeed"
    assert quantity(path) == 5, "stock must be returned exactly once"
