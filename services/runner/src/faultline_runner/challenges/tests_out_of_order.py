"""Grading tests for challenge-out-of-order. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import json
import random
import sqlite3
import tempfile
import threading
import time
from pathlib import Path

import pytest
from solution import Projection

SCHEMA = """
CREATE TABLE entities (entity TEXT PRIMARY KEY, version INTEGER NOT NULL, status TEXT NOT NULL);
CREATE TABLE processed (message_id TEXT PRIMARY KEY);
CREATE TABLE changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL,
    version INTEGER NOT NULL, status TEXT NOT NULL
);
CREATE TABLE dead_letters (message_id TEXT PRIMARY KEY, body TEXT NOT NULL, reason TEXT NOT NULL);
"""


class SlowReads(sqlite3.Connection):
    """Pauses after each SELECT, widening any gap between a check and a write."""

    def execute(self, sql, *args):
        cursor = super().execute(sql, *args)
        if sql.lstrip().upper().startswith("SELECT"):
            time.sleep(0.001)
        return cursor


class FailsOnChanges(SlowReads):
    """The database fails while recording the change, before the commit."""

    def execute(self, sql, *args):
        if sql.lstrip().upper().startswith("INSERT") and "changes" in sql.lower():
            raise sqlite3.OperationalError("disk I/O error (injected)")
        return super().execute(sql, *args)


class FailsOnProcessed(SlowReads):
    """The database fails while recording the message ID."""

    def execute(self, sql, *args):
        if sql.lstrip().upper().startswith("INSERT") and "processed" in sql.lower():
            raise sqlite3.OperationalError("disk I/O error (injected)")
        return super().execute(sql, *args)


def make_db() -> Path:
    path = Path(tempfile.mkdtemp()) / "projection.db"
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    db.close()
    return path


def projection(path: Path, factory=SlowReads) -> Projection:
    def connect():
        return sqlite3.connect(
            path, isolation_level=None, timeout=10, factory=factory, check_same_thread=False
        )

    return Projection(connect)


def message(message_id: str, entity: str, version: int, status: str) -> dict:
    body = json.dumps({"entity": entity, "version": version, "status": status})
    return {"message_id": message_id, "body": body}


def rows(path: Path, sql: str) -> list:
    db = sqlite3.connect(path)
    try:
        return db.execute(sql).fetchall()
    finally:
        db.close()


BRIEF = [
    message("m1", "A", 3, "active"),
    message("m2", "A", 1, "pending"),
    message("m3", "B", 1, "created"),
    message("m4", "A", 2, "approved"),
    message("m5", "B", 2, "active"),
]


def test_out_of_order_brief_events():
    path = make_db()
    consumer = projection(path)
    outcomes = [consumer.handle(m) for m in BRIEF]
    assert outcomes == ["applied", "stale", "applied", "stale", "applied"], outcomes
    assert consumer.state() == {
        "A": {"version": 3, "status": "active"},
        "B": {"version": 2, "status": "active"},
    }
    assert len(rows(path, "SELECT * FROM changes")) == 3, "only applied events are recorded"


def test_out_of_order_duplicate_delivery():
    path = make_db()
    consumer = projection(path)
    assert consumer.handle(BRIEF[0]) == "applied"
    # the consumer crashed after committing, before the ack: the broker redelivers
    assert consumer.handle(BRIEF[0]) == "duplicate"
    assert consumer.handle(BRIEF[1]) == "stale"
    assert consumer.handle(BRIEF[1]) == "duplicate", "a stale message is still handled once"
    assert len(rows(path, "SELECT * FROM changes")) == 1
    assert len(rows(path, "SELECT * FROM processed")) == 2


def test_out_of_order_failure_before_commit():
    for failing in (FailsOnChanges, FailsOnProcessed):
        path = make_db()
        with pytest.raises(sqlite3.OperationalError):
            projection(path, failing).handle(BRIEF[0])
        assert rows(path, "SELECT * FROM processed") == [], "nothing may be recorded"
        assert rows(path, "SELECT * FROM entities") == [], "the update and the ID commit together"
        assert rows(path, "SELECT * FROM changes") == []
        assert projection(path).handle(BRIEF[0]) == "applied", "redelivery processes it normally"


def test_out_of_order_poison_messages():
    path = make_db()
    consumer = projection(path)
    poison = [
        {"message_id": "p1", "body": "{not json"},
        {"message_id": "p2", "body": json.dumps({"entity": "A", "status": "active"})},
        {"message_id": "p3", "body": json.dumps({"entity": "A", "version": "3", "status": "x"})},
    ]
    outcomes = [consumer.handle(m) for m in [poison[0], BRIEF[0], poison[1], poison[2]]]
    assert outcomes == ["quarantined", "applied", "quarantined", "quarantined"], outcomes
    letters = rows(path, "SELECT message_id, body, reason FROM dead_letters ORDER BY message_id")
    assert [(m, b) for m, b, _ in letters] == [(p["message_id"], p["body"]) for p in poison], (
        "keep the original body, unchanged"
    )
    assert all(reason for _, _, reason in letters), "record why each message was quarantined"
    assert consumer.handle(poison[0]) == "duplicate", "a redelivered poison message is handled once"
    assert consumer.state() == {"A": {"version": 3, "status": "active"}}


def test_out_of_order_equal_versions_and_entities():
    path = make_db()
    consumer = projection(path)
    assert consumer.handle(message("x1", "A", 5, "active")) == "applied"
    assert consumer.handle(message("x2", "A", 5, "frozen")) == "stale", "equal is not newer"
    assert consumer.handle(message("x3", "B", 1, "created")) == "applied", "B has its own history"
    assert consumer.handle(message("x4", "A", 6, "closed")) == "applied"
    assert consumer.state() == {
        "A": {"version": 6, "status": "closed"},
        "B": {"version": 1, "status": "created"},
    }


def test_out_of_order_concurrent_deliveries():
    path = make_db()
    consumer = projection(path)
    deliveries = [message(f"v{v}", "A", v, f"status-{v}") for v in range(1, 41)]
    deliveries += random.Random(5).sample(deliveries, 15)  # noqa: S311 (test data) redeliveries
    random.Random(9).shuffle(deliveries)  # noqa: S311 (test data)
    chunks = [deliveries[i::8] for i in range(8)]
    errors: list = []
    outcomes: list = []
    lock = threading.Lock()
    barrier = threading.Barrier(8)

    def worker(chunk):
        barrier.wait()
        for m in chunk:
            try:
                result = consumer.handle(m)
            except Exception as exc:  # report, do not hide
                result = exc
            with lock:
                (errors if isinstance(result, Exception) else outcomes).append(result)

    threads = [threading.Thread(target=worker, args=(c,)) for c in chunks]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert not errors, f"handle raised: {errors[0]!r}"
    assert outcomes.count("duplicate") == 15, "each redelivery is recognized"
    assert consumer.state() == {"A": {"version": 40, "status": "status-40"}}
    versions = [v for (v,) in rows(path, "SELECT version FROM changes ORDER BY id")]
    assert versions == sorted(set(versions)), "an older version was applied after a newer one"
    assert versions[-1] == 40
