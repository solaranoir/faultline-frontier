"""Grading tests for challenge-observation-corrections. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Every database is a real SQLite file under pytest's tmp_path, so separate
connections in separate threads contend for it as separate requests would.
"""

import contextlib
import sqlite3
import threading

import pytest
from solution import handle_patch

SCHEMA = (
    "CREATE TABLE observations "
    "(id INTEGER PRIMARY KEY, signal_db REAL NOT NULL, version INTEGER NOT NULL)"
)


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "observations.db"
    setup = sqlite3.connect(path)
    try:
        setup.execute(SCHEMA)
        setup.execute("INSERT INTO observations VALUES (42, -15.0, 3)")
        setup.commit()
    finally:
        setup.close()
    return path


@pytest.fixture
def conn(db_path):
    connection = sqlite3.connect(db_path, timeout=2)
    yield connection
    connection.close()


def stored(db_path):
    check = sqlite3.connect(db_path)
    try:
        return check.execute("SELECT signal_db, version FROM observations WHERE id = 42").fetchone()
    finally:
        check.close()


def patch(conn, body, oid="42", request_id="req-1", log=None):
    return handle_patch(conn, oid, body, {"X-Request-ID": request_id}, [] if log is None else log)


def run_threads(targets, timeout=6.0):
    threads = [threading.Thread(target=t, daemon=True) for t in targets]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout)
    assert not any(t.is_alive() for t in threads), "a request never finished"


def test_lab_success(conn, db_path):
    log = []
    status, body = patch(conn, {"signal_db": -12, "expected_version": 3}, log=log)
    assert status == 200
    assert body == {"id": 42, "signal_db": -12.0, "version": 4, "request_id": "req-1"}
    assert stored(db_path) == (-12.0, 4)
    assert log == [
        {
            "event": "observation.corrected",
            "request_id": "req-1",
            "observation_id": 42,
            "version": 4,
        }
    ]
    assert not conn.in_transaction


def test_lab_versions_increment(conn, db_path):
    version = 3
    for value in (-12.0, -11.0, -10.0):
        status, body = patch(conn, {"signal_db": value, "expected_version": version})
        assert status == 200 and body["version"] == version + 1
        version = body["version"]
    assert stored(db_path) == (-10.0, 6)


def test_lab_stale_writer_conflicts(conn, db_path):
    log = []
    patch(conn, {"signal_db": -12.0, "expected_version": 3}, request_id="clerk-a", log=log)
    status, body = patch(
        conn, {"signal_db": -14.0, "expected_version": 3}, request_id="clerk-b", log=log
    )
    assert status == 409
    assert body == {"error": "version_conflict", "current_version": 4, "request_id": "clerk-b"}
    assert stored(db_path) == (-12.0, 4), "the rejected write changes nothing"
    assert log[1] == {
        "event": "observation.conflict",
        "request_id": "clerk-b",
        "observation_id": 42,
        "expected_version": 3,
        "current_version": 4,
    }
    assert [e["event"] for e in log] == ["observation.corrected", "observation.conflict"]
    assert not conn.in_transaction


def test_lab_missing_is_404(conn, db_path):
    log = []
    status, body = patch(conn, {"signal_db": -12.0, "expected_version": 1}, oid="99", log=log)
    assert (status, body) == (404, {"error": "not_found", "request_id": "req-1"})
    assert stored(db_path) == (-15.0, 3)
    assert not any(e["event"] == "observation.corrected" for e in log)


def test_lab_validation(conn, db_path):
    cases = [
        ("42", {"signal_db": 60, "expected_version": 3}, ["signal_db"]),
        ("42", {"signal_db": -12.0, "expected_version": 0}, ["expected_version"]),
        ("42", {"signal_db": "-12", "expected_version": 3}, ["signal_db"]),
        ("42", {"signal_db": True, "expected_version": True}, ["expected_version", "signal_db"]),
        ("42", {"signal_db": -12.0, "expected_version": 3.0}, ["expected_version"]),
        ("42", {}, ["expected_version", "signal_db"]),
        ("42", ["not", "an", "object"], ["expected_version", "signal_db"]),
        ("abc", {"signal_db": -12.0, "expected_version": 3}, ["observation_id"]),
        ("0", {"signal_db": -12.0, "expected_version": 3}, ["observation_id"]),
        ("-1", {"signal_db": -12.0, "expected_version": 3}, ["observation_id"]),
    ]
    wrong = []
    for oid, body, fields in cases:
        status, response = patch(conn, body, oid=oid)
        if (status, response.get("error"), response.get("fields")) != (422, "validation", fields):
            wrong.append((oid, body, status, response))
    assert wrong == [], f"expected 422 with the bad fields listed: {wrong}"
    assert stored(db_path) == (-15.0, 3), "nothing is written"
    status, body = patch(conn, {"signal_db": -12.0, "expected_version": 3, "note": "re-read"})
    assert status == 200, "unknown fields are ignored"


def test_lab_request_ids(conn):
    log = []
    _, body = handle_patch(
        conn, "42", {"signal_db": -12.0, "expected_version": 3}, {"x-request-id": "abc"}, log
    )
    assert body["request_id"] == "abc" and log[0]["request_id"] == "abc", (
        "header names are case-insensitive"
    )
    _, first = handle_patch(conn, "42", {"signal_db": -11.0, "expected_version": 4}, {}, log)
    _, second = handle_patch(
        conn, "99", {"signal_db": -11.0, "expected_version": 1}, {"X-Request-ID": ""}, log
    )
    assert first["request_id"] and second["request_id"], (
        "a missing or empty header gets a generated id"
    )
    assert first["request_id"] != second["request_id"]
    assert log[1]["request_id"] == first["request_id"]


def test_lab_concurrent_writers(db_path):
    writers = 6
    start = threading.Barrier(writers, timeout=5)
    results = {}

    def writer(n):
        def run():
            connection = sqlite3.connect(db_path, timeout=2)
            try:
                start.wait()
                results[n] = patch(
                    connection, {"signal_db": float(-n), "expected_version": 3}, request_id=f"r{n}"
                )
            except Exception as error:
                results[n] = ("error", repr(error))
            finally:
                connection.close()

        return run

    run_threads([writer(n) for n in range(1, writers + 1)])
    statuses = sorted(status for status, _ in results.values())
    assert statuses == [200] + [409] * (writers - 1), results
    winner = next(n for n, (status, _) in results.items() if status == 200)
    assert all(body["current_version"] == 4 for status, body in results.values() if status == 409)
    assert stored(db_path) == (float(-winner), 4), "the stored value is the winner's"


def test_lab_check_and_write_atomic(db_path):
    # Both requests are held after any SELECT until the other has also read,
    # so a read-then-write in Python sees version 3 twice.
    gate = threading.Barrier(2, timeout=0.5)

    class GatedCursor(sqlite3.Cursor):
        def execute(self, sql, parameters=()):
            result = super().execute(sql, parameters)
            if sql.lstrip().upper().startswith("SELECT"):
                with contextlib.suppress(threading.BrokenBarrierError):
                    gate.wait()
            return result

    class GatedConnection(sqlite3.Connection):
        def cursor(self, factory=GatedCursor):
            return super().cursor(factory)

        # Connection.execute makes its cursor through cursor() but then runs
        # the statement in C, skipping GatedCursor.execute; route it through.
        def execute(self, sql, parameters=()):
            return self.cursor().execute(sql, parameters)

    statuses = []

    def writer(value):
        def run():
            connection = sqlite3.connect(db_path, timeout=2, factory=GatedConnection)
            try:
                statuses.append(patch(connection, {"signal_db": value, "expected_version": 3})[0])
            finally:
                connection.close()

        return run

    run_threads([writer(-12.0), writer(-14.0)])
    assert sorted(statuses) == [200, 409], statuses
    assert stored(db_path)[1] == 4


def test_lab_busy_database_is_503(db_path):
    holder = sqlite3.connect(db_path)
    holder.execute("BEGIN IMMEDIATE")
    impatient = sqlite3.connect(db_path, timeout=0.1)
    log = []
    try:
        status, body = patch(impatient, {"signal_db": -12.0, "expected_version": 3}, log=log)
        assert (status, body) == (503, {"error": "unavailable", "request_id": "req-1"})
        assert "locked" not in repr(body)
        assert not impatient.in_transaction, "the failed write is rolled back"
        assert log == [
            {
                "event": "observation.failed",
                "request_id": "req-1",
                "observation_id": 42,
                "error": "OperationalError",
            }
        ]
    finally:
        holder.rollback()
        holder.close()
        impatient.close()
    assert stored(db_path) == (-15.0, 3)
