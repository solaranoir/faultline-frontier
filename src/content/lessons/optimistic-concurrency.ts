import { LessonSchema } from "../../schemas/lesson";

/** Issue 338: the optimistic concurrency section of Correct at the Boundary, corrected and expanded. */
export const optimisticConcurrencyLesson = LessonSchema.parse({
  id: "lesson-optimistic-concurrency",
  slug: "optimistic-concurrency",
  title: "Two Clerks, One Ledger: Optimistic Concurrency Control",
  summary:
    "Two clerks corrected the same radio observation a minute apart, and the second save silently erased the first. Make every write say which version it read, let the database refuse stale ones in a single statement, tell a stale record from a missing one, and test it with real concurrent connections.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-optimistic-concurrency",
  estimatedMinutes: 35,
  learningObjectives: [
    "Recognize a lost update in read-modify-write code, even though every individual write succeeds",
    "Prevent lost updates with a version column and an atomic conditional UPDATE, and use the affected-row count to tell success, a stale version and a missing record apart",
    "Explain why optimistic concurrency still takes locks and can still wait, and tell a database operational failure from a version conflict",
    "Report conflicts as HTTP 409 for a body version, and explain where 412 Precondition Failed and If-Match fit",
    "Choose a conflict resolution policy, and test it with both sequential stale-version tests and concurrent integration tests on independent connections",
  ],
  prerequisites: [
    "The Stale Marshal: Race Conditions at the Frontier",
    "Duplicate Writes: The Phantom POST",
    "No Taking It Back: Cancellation, Commit, and Rollback",
  ],
  content: [
    {
      type: "text",
      content:
        "At the Signal Basin records office, observation 42 has a bad signal reading of -15 dB. Clerk A opens it, checks the receiver log and saves -12. Clerk B opened the same record a minute earlier, worked from a different log, and saves -14. Both saves succeed, the screen shows -14, and nobody is told that A's correction was erased. Nothing malfunctioned: each request did exactly what it was written to do. The bug lives at the boundary between two writers and the one record they share.",
    },
    {
      type: "text",
      content:
        "1. The lost update. The clerks' code follows the most common pattern in business software: read a record, change it in memory, write it back. When two of those run against the same row, the second write is based on a value that is no longer current, and it replaces the first writer's change. Each statement is individually atomic and correct; what is missing is any check that the value being replaced is the value the writer actually saw. The example below reproduces it with two real connections to one database file.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / "ledger.db"
    with closing(sqlite3.connect(path)) as setup:
        setup.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, signal_db REAL, version INTEGER)")
        setup.execute("INSERT INTO observations VALUES (42, -15.0, 3)")
        setup.commit()

    with closing(sqlite3.connect(path)) as clerk_a, closing(sqlite3.connect(path)) as clerk_b:
        query = "SELECT signal_db FROM observations WHERE id = 42"
        print("A sees", clerk_a.execute(query).fetchone()[0])   # -15.0
        print("B sees", clerk_b.execute(query).fetchone()[0])   # -15.0

        with clerk_a:   # A saves the correction A made
            clerk_a.execute("UPDATE observations SET signal_db = -12.0 WHERE id = 42")
        with clerk_b:   # B saves a correction made to the old value
            clerk_b.execute("UPDATE observations SET signal_db = -14.0 WHERE id = 42")

        print("stored", clerk_a.execute(query).fetchone()[0])    # -14.0: A's work is gone`,
      explanation:
        "Executable. Both UPDATEs succeed and nothing raises. contextlib.closing closes each connection when its block ends; a sqlite3 connection used as a context manager (with clerk_a:) only commits or rolls back, and does not close.",
    },
    {
      type: "text",
      content:
        "2. Write only if nothing changed. Optimistic concurrency control (OCC) adds a version number to the record. A writer remembers the version it read and makes its write conditional on that version still being there, incrementing it in the same statement. The first writer moves observation 42 from version 3 to 4. The second writer's condition, version = 3, now matches no row, so its write is refused instead of silently applied. The check and the write must be one statement: a SELECT that checks the version followed by a separate UPDATE reopens the gap between them, and two writers can both pass the check.",
    },
    {
      type: "code",
      language: "sql",
      code: `UPDATE observations
SET signal_db = -14.0, version = version + 1
WHERE id = 42 AND version = 3;
-- 1 row updated: the write happened and the record is now at version 4.
-- 0 rows updated: the record is missing, or someone else changed it first.`,
      explanation:
        "Illustrative. The database evaluates the WHERE clause and applies the SET as one atomic operation on the row. version = version + 1 is computed by the database from the stored value, not from a number the client read earlier.",
    },
    {
      type: "text",
      content:
        "3. Read the affected-row count. The row count is the only reliable signal of whether your write happened. One row: success, and the new version is the expected version plus one. Zero rows: the write was refused, and only now is it worth asking why. If the record no longer exists, report it as missing (404 in an API). If it exists at another version, report a conflict and include the current version, so the client can re-read. Never classify before writing: a version read before the UPDATE may already be out of date by the time the UPDATE runs.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
from contextlib import closing


class NotFound(Exception):
    pass


class ConcurrencyConflict(Exception):
    def __init__(self, account_id: int, expected: int, current: int):
        super().__init__(f"account {account_id} is at version {current}, not {expected}")
        self.current = current


def update_balance(db: sqlite3.Connection, account_id: int,
                   balance: int, expected_version: int) -> int:
    with db:  # one transaction: commit on success, roll back on error
        cursor = db.execute(
            "UPDATE accounts SET balance = ?, version = version + 1 "
            "WHERE id = ? AND version = ?",
            (balance, account_id, expected_version),
        )
    if cursor.rowcount == 1:
        return expected_version + 1
    # Zero rows: the write was refused. Only now ask why.
    row = db.execute("SELECT version FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if row is None:
        raise NotFound(account_id)
    raise ConcurrencyConflict(account_id, expected_version, row[0])


with closing(sqlite3.connect(":memory:")) as db:
    db.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT, version INT)")
    db.execute("INSERT INTO accounts VALUES (42, 100, 3)")
    db.commit()
    print(update_balance(db, 42, 500, expected_version=3))          # 4
    try:
        update_balance(db, 42, 900, expected_version=3)
    except ConcurrencyConflict as conflict:
        print("conflict, now at version", conflict.current)          # 4
    try:
        update_balance(db, 7, 900, expected_version=1)
    except NotFound:
        print("account 7 does not exist")
    print(db.execute("SELECT balance, version FROM accounts").fetchone())  # (500, 4)`,
      explanation:
        "Executable. The SELECT after a refused write is only for reporting. The decision that protects the data has already been made, atomically, by the UPDATE. The current version it reports may itself change a moment later, which is fine: the client re-reads before trying again.",
    },
    {
      type: "text",
      content:
        "4. Optimistic does not mean lock-free. A common claim is that optimistic concurrency eliminates locking. It does not. The database still locks to apply each UPDATE: SQLite takes a write lock on the whole database file, and PostgreSQL locks the row. What OCC removes is holding a lock while a person or a slow service thinks. The clerk's form can stay open for ten minutes without blocking anyone, because nothing is locked between the read and the write; the lock lasts only as long as the conditional UPDATE and its commit. A second writer that arrives during that short window still waits for it, and then its condition is evaluated against the committed result.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import tempfile
import threading
import time
from contextlib import closing
from pathlib import Path

with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / "ledger.db"
    with closing(sqlite3.connect(path)) as setup:
        setup.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT, version INT)")
        setup.execute("INSERT INTO accounts VALUES (42, 100, 3)")
        setup.commit()

    first = sqlite3.connect(path, check_same_thread=False)
    first.execute("BEGIN IMMEDIATE")
    first.execute("UPDATE accounts SET balance = 500, version = version + 1 WHERE id = 42 AND version = 3")
    threading.Timer(0.3, first.commit).start()   # first commits 0.3 s from now

    with closing(sqlite3.connect(path, timeout=5)) as second:
        started = time.monotonic()
        with second:
            cursor = second.execute(
                "UPDATE accounts SET balance = 900, version = version + 1 WHERE id = 42 AND version = 3")
        print(f"waited {time.monotonic() - started:.1f} s, then updated {cursor.rowcount} rows")
    first.close()`,
      explanation:
        "Executable. It prints that the second writer waited about 0.3 seconds and then updated 0 rows. The second writer was blocked by the first writer's lock, exactly as it would be with pessimistic locking. The difference is that once the lock was released, its stale condition was refused instead of overwriting.",
    },
    {
      type: "text",
      content:
        "5. Transactions, lock errors and conflicts are different things. In Python's sqlite3 module, a connection used as a context manager (with db:) commits the transaction if the block succeeds and rolls it back if the block raises. It does not close the connection; contextlib.closing or an explicit close() does. The timeout argument to connect() is how long a statement waits for another connection's lock before giving up with sqlite3.OperationalError: database is locked. That error is an operational failure: the database could not perform your write right now, and says nothing about versions. Never translate it into a version conflict. A conflict means the database evaluated your condition and refused it; a lock timeout means it never got that far. Report the first as 409 and the second as a temporary failure (503), and retry them differently.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

with tempfile.TemporaryDirectory() as folder:
    path = Path(folder) / "ledger.db"
    with closing(sqlite3.connect(path)) as setup:
        setup.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT, version INT)")
        setup.execute("INSERT INTO accounts VALUES (42, 100, 3)")
        setup.commit()

    with closing(sqlite3.connect(path)) as first, closing(sqlite3.connect(path, timeout=0.2)) as second:
        first.execute("BEGIN IMMEDIATE")          # first takes the write lock and keeps it
        first.execute("UPDATE accounts SET balance = 500, version = version + 1 WHERE id = 42 AND version = 3")
        try:
            with second:                          # waits up to 0.2 s for the lock
                second.execute("UPDATE accounts SET balance = 900, version = version + 1 WHERE id = 42 AND version = 3")
        except sqlite3.OperationalError as error:
            print("second writer:", error)         # database is locked
        first.commit()
        print(second.execute("SELECT balance, version FROM accounts").fetchone())  # (500, 4)`,
      explanation:
        "Executable. The second writer's failure carries no information about versions: when it retries after the lock is released, it may still get a conflict, or, if it re-read first, succeed. That is why a function that writes conditionally must let OperationalError propagate instead of catching every exception as a conflict.",
    },
    {
      type: "text",
      content:
        "6. Conflicts at the API boundary. When the expected version travels in the request body, as in this course's observation API, a refused write is reported as 409 Conflict, with the current version in the response so the client can re-read. HTTP also has a standard mechanism for the same idea. The server sends the record's version as an ETag header. The client sends it back in If-Match, and the server answers 412 Precondition Failed when the record has changed. A server that requires conditional writes can answer 428 Precondition Required to a request that sends no If-Match. Both designs work; pick one per API and document it. The rest of this lesson and its lab use the body version with 409.",
    },
    {
      type: "code",
      language: "http",
      code: `PATCH /observations/42 HTTP/1.1
Content-Type: application/json

{"signal_db": -14.0, "expected_version": 3}

HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": "version_conflict", "current_version": 4}

# The same idea with HTTP preconditions:
PATCH /observations/42 HTTP/1.1
If-Match: "3"

HTTP/1.1 412 Precondition Failed
ETag: "4"`,
      explanation:
        "Illustrative. A 409 body should carry what the client needs to recover, at least the current version, without exposing internal details. With If-Match, the version lives in headers and the server compares it against the record's current ETag.",
    },
    {
      type: "text",
      content:
        "7. What to do with a conflict. A conflict is not an error to hide; it is a decision someone has to make. Common policies: reject and re-read, where the client fetches the current record, shows the user what changed and lets them decide (the default for human edits like the clerks'). Retry with recomputation, where an automated writer re-reads, recomputes its change from the new value and tries again, with a bound on attempts. Merge, where changes to different fields are combined automatically and only overlapping changes are refused. Deliberate last-writer-wins, where overwriting really is acceptable and is chosen on purpose, not by accident. And for commutative changes such as counters, skip versions entirely and let the database apply the change: UPDATE accounts SET balance = balance - 10 cannot lose an update, because it never writes a value computed from a stale read.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Optimistic concurrency fits when conflicting writes are uncommon, such as people editing different records, or the same record minutes apart. Nobody holds a lock while thinking, and the occasional loser re-reads. Under heavy contention on the same row, most writers lose and retry, wasting work. There, a short pessimistic lock (SELECT ... FOR UPDATE in PostgreSQL) or a single atomic update works better.",
    },
    {
      type: "text",
      content:
        "8. Testing: stale versions and real concurrency. Two kinds of test protect this code, and they prove different things. A sequential stale-version test calls the function twice with the same expected version and checks that the second call conflicts and the stored data is the first writer's. It is fast and deterministic, and it proves the decision logic. It does not prove the check and the write are atomic: a SELECT-then-UPDATE implementation passes it too, because nothing runs in between. A concurrent integration test starts several threads, each with its own connection to a real database file, releases them together with a barrier, and checks that exactly one wins. Each thread needs its own connection, because connections are not meant to be shared across threads. Give it a lock timeout long enough that a short wait is not mistaken for a failure, and always close connections in a fixture or a finally block.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading
from contextlib import closing

import pytest

from ledger import ConcurrencyConflict, update_balance   # the function from section 3

SCHEMA = "CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INT, version INT)"


@pytest.fixture
def db_path(tmp_path):
    path = tmp_path / "ledger.db"
    setup = sqlite3.connect(path)
    try:
        setup.execute(SCHEMA)
        setup.execute("INSERT INTO accounts VALUES (42, 100, 3)")
        setup.commit()
    finally:
        setup.close()
    return path


@pytest.fixture
def db(db_path):
    connection = sqlite3.connect(db_path)
    yield connection
    connection.close()          # runs even when the test fails


def test_stale_version_is_rejected(db):
    assert update_balance(db, 42, 500, expected_version=3) == 4
    with pytest.raises(ConcurrencyConflict):
        update_balance(db, 42, 900, expected_version=3)    # same stale version
    assert db.execute("SELECT balance, version FROM accounts").fetchone() == (500, 4)


def test_concurrent_writers_one_wins(db_path):
    start = threading.Barrier(5)
    results = []

    def clerk(balance):
        connection = sqlite3.connect(db_path, timeout=5)   # one connection per thread
        try:
            start.wait()                                   # all five write at once
            results.append(("won", update_balance(connection, 42, balance, 3)))
        except ConcurrencyConflict:
            results.append(("conflict", balance))
        finally:
            connection.close()

    threads = [threading.Thread(target=clerk, args=(b,)) for b in (200, 300, 400, 500, 600)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert sorted(kind for kind, _ in results) == ["conflict"] * 4 + ["won"]
    with closing(sqlite3.connect(db_path)) as check:
        balance, version = check.execute("SELECT balance, version FROM accounts").fetchone()
    assert version == 4 and balance not in {b for kind, b in results if kind == "conflict"}`,
      explanation:
        "Executable with pytest, with update_balance saved as ledger.py. A concurrent test can pass by luck, because a buggy implementation only fails when the threads interleave badly. Run it repeatedly, or make the race deterministic by pausing every writer after its read until all have read. This lesson's Proving Grounds does that. An in-memory dict cannot stand in for the database here, because it has no atomic conditional write to test.",
    },
    {
      type: "text",
      content:
        "9. Debrief. A lost update happens when a write is based on a value that is no longer current, and every statement involved still succeeds. A version column and an atomic conditional UPDATE turn that silent overwrite into a refused write, and the affected-row count tells success from refusal. After a refusal, classify: missing is 404, a different version is a conflict (409 with the current version). Optimistic concurrency still locks and can still wait; it only avoids holding locks across think time. A lock timeout is an operational failure, never a conflict. Decide on a conflict policy explicitly, and test both the decision logic and real concurrency on independent connections. Following the Signal turns to the other half of a service boundary: seeing where a request's time goes as it crosses from one service to the next.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Enforce correctness where the shared state lives. A check in application code describes what you hoped was true; a condition in the write is what the database guarantees.",
    },
  ],
  simulationId: "sim-optimistic-concurrency",
  quizId: "quiz-optimistic-concurrency",
  tags: ["optimistic-concurrency", "sqlite", "transactions", "http", "testing"],
  published: true,
  version: 1,
});
