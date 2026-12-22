"""Grading tests for challenge-isolation-and-invariants. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Every database is a real SQLite file in WAL mode under pytest's tmp_path, so
separate connections behave as separate clients would.
"""

import contextlib
import sqlite3
import threading

import pytest
from solution import InsufficientFunds, InvalidAmount, UnknownAccount, payout_summary, withdraw

SCHEMA = """
CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
CREATE TABLE payouts (
    id INTEGER PRIMARY KEY,
    account_id INTEGER NOT NULL,
    amount INTEGER NOT NULL
);
"""


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "bank.db"
    setup = sqlite3.connect(path)
    try:
        setup.execute("PRAGMA journal_mode=WAL")
        setup.executescript(SCHEMA)
        setup.execute("INSERT INTO accounts VALUES (1, 100)")
        setup.commit()
    finally:
        setup.close()
    return path


@pytest.fixture
def conn(db_path):
    connection = sqlite3.connect(db_path, timeout=2)
    yield connection
    connection.close()


def state(db_path):
    check = sqlite3.connect(db_path)
    try:
        balance = check.execute("SELECT balance FROM accounts WHERE id = 1").fetchone()[0]
        paid = check.execute("SELECT coalesce(sum(amount), 0), count(*) FROM payouts").fetchone()
        return balance, paid[0], paid[1]
    finally:
        check.close()


def run_threads(targets, timeout=6.0):
    threads = [threading.Thread(target=t, daemon=True) for t in targets]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout)
    assert not any(t.is_alive() for t in threads), "a withdrawal never finished"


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


def is_select(sql):
    return sql.lstrip().upper().startswith("SELECT")


def test_iso_withdraw_success(conn, db_path):
    assert withdraw(conn, 1, 30) == 70
    assert state(db_path) == (70, 30, 1), "the balance and one payout row are committed"
    assert not conn.in_transaction, "no transaction is left open"
    assert withdraw(conn, 1, 70) == 0, "the whole balance can be paid out"
    assert state(db_path) == (0, 100, 2)


def test_iso_rejects_invalid_amounts(conn, db_path):
    for bad in [0, -5, 2.5, True, "80", None, 80.0]:
        with pytest.raises(InvalidAmount):
            withdraw(conn, 1, bad)
        assert state(db_path) == (100, 0, 0), f"withdraw({bad!r}) changed the account"
        assert not conn.in_transaction


def test_iso_insufficient_and_unknown(conn, db_path):
    with pytest.raises(InsufficientFunds):
        withdraw(conn, 1, 101)
    with pytest.raises(UnknownAccount):
        withdraw(conn, 7, 10)
    assert state(db_path) == (100, 0, 0), "a refused withdrawal changes nothing"
    assert not conn.in_transaction


def test_iso_concurrent_withdrawals_keep_the_invariant(db_path):
    workers = 8
    start = threading.Barrier(workers, timeout=5)
    outcomes = []

    def worker():
        connection = sqlite3.connect(db_path, timeout=3)
        try:
            start.wait()
            outcomes.append(("paid", withdraw(connection, 1, 30)))
        except InsufficientFunds:
            outcomes.append(("refused", None))
        except Exception as error:
            outcomes.append(("error", repr(error)))
        finally:
            connection.close()

    run_threads([worker] * workers)
    errors = [o for o in outcomes if o[0] == "error"]
    assert not errors, f"withdrawals failed instead of paying or refusing: {errors}"
    assert sum(1 for kind, _ in outcomes if kind == "paid") == 3, outcomes
    assert state(db_path) == (10, 90, 3), "paid out + balance always equals the opening 100"


def test_iso_check_and_write_cannot_interleave(db_path):
    # Each worker is held after any SELECT until the other has also read, so
    # code that reads the balance and then writes sees 100 twice. A
    # conditional UPDATE does not depend on what was read.
    gate = threading.Barrier(2, timeout=0.5)

    def hold_after_select(sql):
        if is_select(sql):
            with contextlib.suppress(threading.BrokenBarrierError):
                gate.wait()

    GatedConnection = intercepting(after=hold_after_select)

    outcomes = []

    def worker():
        connection = sqlite3.connect(db_path, timeout=3, factory=GatedConnection)
        try:
            outcomes.append(("paid", withdraw(connection, 1, 80)))
        except InsufficientFunds:
            outcomes.append(("refused", None))
        except Exception as error:
            outcomes.append(("error", repr(error)))
        finally:
            connection.close()

    run_threads([worker, worker])
    assert sorted(kind for kind, _ in outcomes) == ["paid", "refused"], outcomes
    balance, paid, _ = state(db_path)
    assert paid <= 100, f"${paid} was paid out of a $100 balance"
    assert (balance, paid) == (20, 80)


def test_iso_balance_and_payout_commit_together(db_path):
    # The second write statement of the withdrawal fails, as a full disk would.
    writes = []

    def fail_second_write(sql):
        if sql.lstrip().upper().startswith(("INSERT", "UPDATE", "DELETE", "REPLACE")):
            writes.append(sql)
            if len(writes) == 2:
                raise sqlite3.OperationalError("disk I/O error (injected)")

    FailingConnection = intercepting(before=fail_second_write)

    connection = sqlite3.connect(db_path, timeout=2, factory=FailingConnection)
    try:
        with pytest.raises(sqlite3.OperationalError):
            withdraw(connection, 1, 40)
        assert not connection.in_transaction, "the failed withdrawal is rolled back"
    finally:
        connection.close()
    assert state(db_path) == (100, 0, 0), "neither the balance nor the ledger changed"


def test_iso_summary_is_one_snapshot(db_path):
    seed = sqlite3.connect(db_path)
    seed.executemany(
        "INSERT INTO payouts (account_id, amount) VALUES (1, ?)", [(10,), (10,), (10,)]
    )
    seed.commit()
    seed.close()

    # After the summary's first SELECT, another client records a $5 payout.
    interrupted = []

    def record_payout_after_first_select(sql):
        if is_select(sql) and not interrupted:
            interrupted.append(sql)
            other = sqlite3.connect(db_path, timeout=2)
            try:
                other.execute("INSERT INTO payouts (account_id, amount) VALUES (1, 5)")
                other.commit()
            finally:
                other.close()

    InterruptedConnection = intercepting(after=record_payout_after_first_select)

    connection = sqlite3.connect(db_path, timeout=2, factory=InterruptedConnection)
    try:
        summary = payout_summary(connection)
        assert not connection.in_transaction, "the read transaction is closed"
    finally:
        connection.close()
    assert interrupted, "the summary reads with SELECT"
    assert tuple(summary) in {(3, 30), (4, 35)}, (
        f"{tuple(summary)} mixes two views of the table: the count and total disagree"
    )
