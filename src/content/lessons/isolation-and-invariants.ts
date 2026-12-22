import { LessonSchema } from "../../schemas/lesson";

/** Issue 329: the isolation section of Atomicity Has Boundaries, corrected and expanded. */
export const isolationAndInvariantsLesson = LessonSchema.parse({
  id: "lesson-isolation-and-invariants",
  slug: "isolation-and-invariants",
  title: "Atomicity Has Boundaries: Database Isolation and Business Invariants",
  summary:
    "Two clerks at the Phantom Flats assay office each paid an $80 draft from a $100 strongbox, and the books still looked fine. Tell read anomalies from lost updates, learn what each isolation level and each database actually promises, keep the check and the write in one statement, and test the business invariant instead of the absence of errors.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-isolation-and-invariants",
  estimatedMinutes: 35,
  learningObjectives: [
    "Tell read anomalies (dirty, non-repeatable and phantom reads) from lost updates, and explain why an isolation level that prevents one may not prevent the other",
    "Describe what READ COMMITTED, REPEATABLE READ and SERIALIZABLE promise in PostgreSQL, MySQL and SQLite, and why the same code behaves differently on each",
    "Read consistent results by running related queries in one statement or one read transaction",
    "Prevent overspending with a validated amount and a conditional UPDATE that records its ledger row in the same transaction",
    "Test a business invariant that can be measured directly, with deterministic interleavings on independent connections",
  ],
  prerequisites: [
    "Two Clerks, One Ledger: Optimistic Concurrency Control",
    "No Taking It Back: Cancellation, Commit, and Rollback",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Phantom Flats assay office keeps a strongbox holding $100 for a prospecting company. At noon two clerks receive two $80 drafts against it at the same moment. Each clerk checks the box, sees $100, pays out $80 and writes the new balance in the book: $20. Both payouts succeed, the book shows $20, and nobody notices that $160 left a box that held $100. A database transaction makes its own changes all-or-nothing, but it does not, by itself, stop two transactions from each deciding on the same stale view. This lesson is about what concurrent transactions can see of each other, and how to prove that the rule your business cares about still holds.",
    },
    {
      type: "text",
      content:
        "1. Two different problems. Isolation is the part of a database's promise that governs what concurrent transactions can see of each other's work. The failures it allows fall into two families, and keeping them apart is half the battle. Read anomalies are about what a transaction sees: a report that reads numbers from two different moments and adds them up. Write anomalies are about what survives: a write based on a value that changed after it was read, which silently replaces another transaction's work. The assay office's problem is the second kind, the lost update. A setting that prevents read anomalies does not necessarily prevent it, and a fix for lost updates does nothing for an inconsistent report.",
    },
    {
      type: "text",
      content:
        "2. Read anomalies. A dirty read sees another transaction's change before it commits; if that transaction rolls back, the reader acted on data that never existed. A non-repeatable read reads the same row twice in one transaction and gets two values, because someone committed an update in between. A phantom read repeats a query and gets a different set of rows, because someone inserted or deleted matching rows in between. The office's end-of-day report counts the payouts and totals them in two queries. If a clerk records a payout between the two, the count and the total describe different sets of rows, and no single moment ever looked like the report. The example uses two connections to one SQLite file in WAL mode, the usual mode for concurrent readers and writers.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / "assay.db"
    with closing(sqlite3.connect(path)) as setup:
        setup.execute("PRAGMA journal_mode=WAL")
        setup.execute("CREATE TABLE payouts (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL)")
        setup.executemany("INSERT INTO payouts (amount) VALUES (?)", [(10,), (10,), (10,)])
        setup.commit()

    with closing(sqlite3.connect(path)) as report, closing(sqlite3.connect(path)) as clerk:
        def clerk_pays_5():
            with clerk:
                clerk.execute("INSERT INTO payouts (amount) VALUES (5)")

        # Two statements, no transaction: each SELECT sees the table as it is then.
        count = report.execute("SELECT count(*) FROM payouts").fetchone()[0]
        clerk_pays_5()
        total = report.execute("SELECT sum(amount) FROM payouts").fetchone()[0]
        print("without a transaction:", count, "payouts totalling", total)   # 3 payouts totalling 35

        # One read transaction: both SELECTs read the same snapshot.
        report.execute("BEGIN")
        count = report.execute("SELECT count(*) FROM payouts").fetchone()[0]
        clerk_pays_5()
        total = report.execute("SELECT sum(amount) FROM payouts").fetchone()[0]
        report.rollback()   # end the read transaction
        print("inside one transaction:", count, "payouts totalling", total)  # 4 payouts totalling 35`,
      explanation:
        "Executable. Python's sqlite3 module, in its default mode, opens a transaction automatically only before INSERT, UPDATE, DELETE and REPLACE, never before a SELECT. So two SELECTs on their own are two separate snapshots. An explicit BEGIN makes them one read transaction: in WAL mode SQLite gives it a snapshot taken at its first read, so the clerk's later payout is invisible until the transaction ends. Ending it with rollback() is normal for a read-only transaction. A single statement, SELECT count(*), sum(amount), would be consistent on its own.",
    },
    {
      type: "text",
      content:
        "3. What each isolation level promises, and where. The SQL standard names four levels by the read anomalies they forbid: READ UNCOMMITTED allows all three; READ COMMITTED forbids dirty reads; REPEATABLE READ also forbids non-repeatable reads; SERIALIZABLE requires that the result equal some one-at-a-time order of the transactions. Real databases implement these differently, so the level's name alone does not tell you what your code will do. PostgreSQL defaults to READ COMMITTED, where every statement sees a fresh snapshot; it never allows dirty reads, even when asked for READ UNCOMMITTED; its REPEATABLE READ is snapshot isolation, which also prevents phantoms; and its SERIALIZABLE detects dangerous interleavings and aborts one transaction with a serialization failure (SQLSTATE 40001) that the application must retry. MySQL's InnoDB defaults to REPEATABLE READ, where plain SELECTs read a snapshot but UPDATE and locking reads act on the latest committed rows. SQLite allows only one writer at a time, so its writes are serializable, and in WAL mode a read transaction sees one snapshot for its whole duration.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "The same read-then-write code can lose an update on one database, raise a retryable error on another, and wait on a lock on a third. On PostgreSQL READ COMMITTED it loses the update; on PostgreSQL REPEATABLE READ the second writer fails with \"could not serialize access due to concurrent update\"; on MySQL REPEATABLE READ it loses the update, because the UPDATE writes the value computed from the old snapshot. Test against the database you deploy, at the level you configure.",
    },
    {
      type: "text",
      content:
        "4. The lost update, measured properly. Here is the assay office, reproduced with two connections and the interleaving forced: both clerks read, then both write. The original version of this example checked only the final balance, which comes out at a plausible $20. That proves nothing. The invariant the business cares about is that money is neither created nor lost: everything paid out plus what remains equals what was deposited. To check it, each payout must leave a record, so the example writes a payouts row in the same transaction as the balance change. Now the invariant is something a test can measure directly.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

SCHEMA = """
CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
CREATE TABLE payouts (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, amount INTEGER NOT NULL);
INSERT INTO accounts VALUES (1, 100);
"""

with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / "assay.db"
    with closing(sqlite3.connect(path)) as setup:
        setup.executescript(SCHEMA)

    with closing(sqlite3.connect(path)) as clerk_a, closing(sqlite3.connect(path)) as clerk_b:
        balance = "SELECT balance FROM accounts WHERE id = 1"
        seen_by_a = clerk_a.execute(balance).fetchone()[0]   # 100
        seen_by_b = clerk_b.execute(balance).fetchone()[0]   # 100: both checks pass
        for clerk, seen in ((clerk_a, seen_by_a), (clerk_b, seen_by_b)):
            if seen >= 80:
                with clerk:
                    clerk.execute("UPDATE accounts SET balance = ? WHERE id = 1", (seen - 80,))
                    clerk.execute("INSERT INTO payouts (account_id, amount) VALUES (1, 80)")

        final = clerk_a.execute(balance).fetchone()[0]
        paid = clerk_a.execute("SELECT sum(amount) FROM payouts").fetchone()[0]
        print("balance:", final)                           # 20, which looks plausible
        print("paid out:", paid)                           # 160
        print("invariant holds:", paid + final == 100)     # False: $80 appeared from nowhere`,
      explanation:
        "Executable. Every statement succeeds and nothing raises. The payouts table, written in the same transaction as each balance change, is what exposes the bug: $160 recorded against a box that held $100. Without that record, the only evidence would be a balance that looks reasonable.",
    },
    {
      type: "text",
      content:
        "5. Check and write in one statement. The fix is to stop deciding in Python on a value read earlier. Put the check in the UPDATE itself: lower the balance only where it still covers the amount, and let the affected-row count say whether it happened. The database evaluates the condition and applies the change as one atomic step on the row, so a second clerk's UPDATE sees the first clerk's committed result and matches nothing. Record the payout in the same transaction, so the balance and the ledger can never disagree. Validate the amount before touching the database: a negative withdrawal would quietly become a deposit, a float invites rounding errors in money, and bool is a subclass of int, so True would pass for $1. Store money as whole units, such as dollars here or cents in practice, never as floats.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing


class InvalidAmount(ValueError):
    pass


class InsufficientFunds(Exception):
    pass


def withdraw(db: sqlite3.Connection, account_id: int, amount: int) -> int:
    if isinstance(amount, bool) or not isinstance(amount, int) or amount <= 0:
        raise InvalidAmount(f"amount must be a positive whole number of dollars, got {amount!r}")
    with db:  # the balance and the ledger row commit together, or neither does
        cursor = db.execute(
            "UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?",
            (amount, account_id, amount),
        )
        if cursor.rowcount == 0:
            raise InsufficientFunds(account_id)   # the with block rolls back
        db.execute("INSERT INTO payouts (account_id, amount) VALUES (?, ?)", (account_id, amount))
    return db.execute("SELECT balance FROM accounts WHERE id = ?", (account_id,)).fetchone()[0]


with closing(sqlite3.connect(":memory:")) as db:
    db.executescript("""
        CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
        CREATE TABLE payouts (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, amount INTEGER NOT NULL);
        INSERT INTO accounts VALUES (1, 100);
    """)
    print(withdraw(db, 1, 80))                    # 20
    for amount in (80, -50, 2.5, True):
        try:
            withdraw(db, 1, amount)
        except (InsufficientFunds, InvalidAmount) as refused:
            print(type(refused).__name__, amount)  # InsufficientFunds 80, then InvalidAmount x3
    paid = db.execute("SELECT coalesce(sum(amount), 0) FROM payouts").fetchone()[0]
    balance = db.execute("SELECT balance FROM accounts").fetchone()[0]
    print(paid, balance, paid + balance == 100)   # 80 20 True`,
      explanation:
        "Executable. Raising inside the with block rolls the transaction back, so a refused withdrawal leaves no partial change. Other correct designs exist: SELECT ... FOR UPDATE in PostgreSQL or MySQL locks the row so the second clerk waits and then reads $20; SERIALIZABLE turns the race into a retryable error; a version column (Two Clerks, One Ledger) refuses the stale write. All of them keep the decision and the write together. The conditional UPDATE is the simplest when the rule fits in a WHERE clause.",
    },
    {
      type: "text",
      content:
        "6. Testing the invariant. A test that runs two withdrawals one after the other proves the logic but not the concurrency: nothing can interleave. A test that starts two threads and hopes for a bad interleaving passes most of the time even against broken code. Make the bad interleaving certain instead. Give each thread its own connection, as separate clients would have, and pause every worker after each read until the other has also read. Code that reads and then writes is now guaranteed to see $100 twice, while a conditional UPDATE doesn't depend on any earlier read and still pays exactly once. Then assert the invariant itself, not merely that nothing raised.",
    },
    {
      type: "code",
      language: "python",
      code: `import contextlib
import sqlite3
import threading

import pytest

from assay import InsufficientFunds, withdraw   # the function from section 5

SCHEMA = """
CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
CREATE TABLE payouts (id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, amount INTEGER NOT NULL);
INSERT INTO accounts VALUES (1, 100);
"""


def pausing_after_reads(gate):
    """A Connection class that waits at the gate after every SELECT."""

    class Paused(sqlite3.Connection):
        def execute(self, sql, parameters=()):
            cursor = super().execute(sql, parameters)
            if sql.lstrip().upper().startswith("SELECT"):
                with contextlib.suppress(threading.BrokenBarrierError):
                    gate.wait()   # hold until the other clerk has read too
            return cursor

    return Paused


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "assay.db"
    with contextlib.closing(sqlite3.connect(path)) as setup:
        setup.executescript(SCHEMA)
    return path


def test_two_withdrawals_never_overspend(db_path):
    gate = threading.Barrier(2, timeout=0.5)
    outcomes = []

    def clerk():
        db = sqlite3.connect(db_path, timeout=3, factory=pausing_after_reads(gate))
        try:
            outcomes.append(withdraw(db, 1, 80))
        except InsufficientFunds:
            outcomes.append("refused")
        finally:
            db.close()

    threads = [threading.Thread(target=clerk) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    with contextlib.closing(sqlite3.connect(db_path)) as check:
        paid = check.execute("SELECT coalesce(sum(amount), 0) FROM payouts").fetchone()[0]
        balance = check.execute("SELECT balance FROM accounts").fetchone()[0]
    assert paid + balance == 100          # the invariant: no money created or lost
    assert paid <= 100                    # never more paid out than was there
    assert sorted(map(str, outcomes)) == ["20", "refused"]`,
      explanation:
        "Executable with pytest, with withdraw saved as assay.py. The pausing connection overrides Connection.execute, which is what withdraw calls; code that uses cursor().execute needs the cursor intercepted too. The barrier's timeout keeps a worker that never reads again from waiting forever. Run against the read-then-write version, this test fails every time: 160 + 20 is not 100.",
    },
    {
      type: "text",
      content:
        "7. Debrief. Isolation controls what concurrent transactions see. Read anomalies (dirty, non-repeatable, phantom) make a reader combine different moments; read related values in one statement or one read transaction. Lost updates let a writer replace work it never saw; keep the check and the write in one conditional statement, or lock, or use SERIALIZABLE and retry. Each database implements the levels differently, so test where you deploy. Record enough to measure the business invariant, and assert it under a forced worst-case interleaving. The Dispatch That Never Left moves to the edge of the transaction itself: what happens when a committed change also has to reach a message broker.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Two requests withdraw from the same account at once and the balance never goes negative, but the customer was paid twice. What happened, and how do you fix and test it? Both read the balance before either wrote, so both checks passed and the second write replaced the first: a lost update. Fix it by making the check part of the write (UPDATE ... WHERE balance >= amount and check the row count), by locking the row, or by running at SERIALIZABLE and retrying, and record each payout in the same transaction. Test the invariant that paid-out plus balance equals deposits, with the interleaving forced on separate connections.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: An isolation level is a promise about what transactions can see, not about what your business needs. Decide the invariant, keep the decision and the write together, and measure the invariant directly.",
    },
  ],
  simulationId: "sim-isolation-and-invariants",
  quizId: "quiz-isolation-and-invariants",
  tags: ["isolation-levels", "transactions", "sqlite", "invariants", "testing"],
  published: true,
  version: 1,
});
