"""Grading tests for challenge-optimistic-concurrency. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Every database is a real SQLite file under pytest's tmp_path, so separate
connections in separate threads contend for it as separate clients would.
"""

import contextlib
import sqlite3
import threading

import pytest
from solution import NotFound, VersionConflict, correct_signal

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


def stored(db_path, observation_id=42):
    check = sqlite3.connect(db_path)
    try:
        return check.execute(
            "SELECT signal_db, version FROM observations WHERE id = ?", (observation_id,)
        ).fetchone()
    finally:
        check.close()


def run_threads(targets, timeout=6.0):
    threads = [threading.Thread(target=t, daemon=True) for t in targets]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout)
    assert not any(t.is_alive() for t in threads), "a writer never finished"


def test_occ_success_increments_version(conn, db_path):
    assert correct_signal(conn, 42, -12.0, 3) == 4
    assert stored(db_path) == (-12.0, 4), "the new value and version are committed"
    assert not conn.in_transaction, "no transaction is left open"
    assert correct_signal(conn, 42, -11.0, 4) == 5
    assert stored(db_path) == (-11.0, 5)


def test_occ_stale_version_conflicts(conn, db_path):
    correct_signal(conn, 42, -12.0, 3)
    with pytest.raises(VersionConflict) as caught:
        correct_signal(conn, 42, -14.0, 3)
    assert (caught.value.expected, caught.value.current) == (3, 4)
    assert stored(db_path) == (-12.0, 4), "the stale write changes nothing"
    assert not conn.in_transaction


def test_occ_missing_is_not_found(conn, db_path):
    with pytest.raises(NotFound):
        correct_signal(conn, 99, -12.0, 1)
    assert stored(db_path) == (-15.0, 3)
    assert not conn.in_transaction


def test_occ_concurrent_writers_one_wins(db_path):
    writers = 8
    start = threading.Barrier(writers, timeout=5)
    outcomes = {}

    def writer(n):
        def run():
            connection = sqlite3.connect(db_path, timeout=2)
            try:
                start.wait()
                outcomes[n] = ("won", correct_signal(connection, 42, float(-n), 3))
            except VersionConflict as conflict:
                outcomes[n] = ("conflict", conflict.current)
            except Exception as error:
                outcomes[n] = ("error", repr(error))
            finally:
                connection.close()

        return run

    run_threads([writer(n) for n in range(1, writers + 1)])
    winners = [n for n, (kind, _) in outcomes.items() if kind == "won"]
    errors = [o for o in outcomes.values() if o[0] == "error"]
    assert not errors, f"writers failed instead of winning or conflicting: {errors}"
    assert len(winners) == 1, f"exactly one writer wins, got {len(winners)}"
    assert all(o == ("conflict", 4) for n, o in outcomes.items() if n != winners[0])
    assert stored(db_path) == (float(-winners[0]), 4), "the stored value is the winner's"


def test_occ_check_and_write_are_atomic(db_path):
    # Both writers are held after any SELECT until the other has also read,
    # so a read-then-write in Python sees version 3 twice. A conditional
    # UPDATE never depends on what was read, so exactly one still wins.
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

    outcomes = []

    def writer(value):
        def run():
            connection = sqlite3.connect(db_path, timeout=2, factory=GatedConnection)
            try:
                outcomes.append(("won", correct_signal(connection, 42, value, 3)))
            except VersionConflict:
                outcomes.append(("conflict", None))
            except Exception as error:
                outcomes.append(("error", repr(error)))
            finally:
                connection.close()

        return run

    run_threads([writer(-12.0), writer(-14.0)])
    assert sorted(kind for kind, _ in outcomes) == ["conflict", "won"], outcomes
    assert stored(db_path)[1] == 4, "the version moves exactly once"


def test_occ_busy_database_is_not_a_conflict(db_path):
    holder = sqlite3.connect(db_path)
    holder.execute("BEGIN IMMEDIATE")  # another client holds the write lock
    impatient = sqlite3.connect(db_path, timeout=0.1)
    try:
        with pytest.raises(sqlite3.OperationalError):
            correct_signal(impatient, 42, -12.0, 3)
        assert not impatient.in_transaction, "the failed write is rolled back"
    finally:
        holder.rollback()
        holder.close()
        impatient.close()
    assert stored(db_path) == (-15.0, 3)
