import { LessonSchema } from "../../schemas/lesson";

export const missingSupplyCrateLesson = LessonSchema.parse({
  id: "lesson-missing-supply-crate",
  slug: "missing-supply-crate",
  title: "The Missing Supply Crate",
  summary:
    "Two orders read the same stock count and one update vanishes. Find the race, let the database do the arithmetic, and prove it with a test that forces the interleaving.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-missing-supply-crate",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain how two concurrent read-modify-write requests lose an update",
    "State the invariant an inventory decrement must preserve",
    "Replace read-then-write code with a single atomic conditional update",
    "Distinguish a process-local lock from protection the database enforces for every process",
    "Write a test that forces the interleaving and asserts final state and success counts",
  ],
  prerequisites: ["Python functions and exceptions", "Basic SQL (SELECT and UPDATE)", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "The quartermaster at Fort Ledger keeps ten supply crates in stock, and the stock count lives in one database row. Two outposts order a crate in the same instant. Each order runs the same handler: read the stock, check that a crate is left, write back one fewer. Both orders succeed, both outposts are told a crate is on its way, and two crates leave the warehouse. The expected result is simple: ten minus two is eight. The database says nine. Nobody saw an error, and one crate has vanished from the books.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def purchase_racy(conn: sqlite3.Connection, item: str, qty: int = 1, pause=lambda: None) -> bool:
    """Read, decide, then write: correct one at a time, wrong side by side."""
    (stock,) = conn.execute(
        "SELECT stock FROM inventory WHERE item = ?", (item,)
    ).fetchone()
    if stock < qty:
        return False
    pause()  # the gap: another request can run here
    conn.execute(
        "UPDATE inventory SET stock = ? WHERE item = ?", (stock - qty, item)
    )
    conn.commit()
    return True`,
      explanation:
        "Executable. The handler reads the stock, decides in Python, and writes an absolute value it computed from that read. pause() does nothing in production; the demonstration below uses it to hold each request in the gap between its read and its write.",
    },
    {
      type: "text",
      content:
        "1. Sequential and concurrent execution. Run one order after the other and the handler is correct: the second order reads 9 and writes 8. Run them concurrently, meaning their steps can interleave in any order, and a different schedule is possible: order A reads 10, order B reads 10, A writes 9, B writes 9. This is a race condition: the result depends on the timing of operations that nobody controls. The specific damage here is a lost update. B wrote a value computed from a read that A's write had already made stale, so A's decrement was overwritten as if it never happened.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading
from pathlib import Path

from crate import purchase_racy


def demonstrate(db: Path) -> int:
    setup = sqlite3.connect(db)
    setup.execute("DROP TABLE IF EXISTS inventory")
    setup.execute("CREATE TABLE inventory (item TEXT PRIMARY KEY, stock INTEGER NOT NULL)")
    setup.execute("INSERT INTO inventory VALUES ('crate', 10)")
    setup.commit()

    both_have_read = threading.Barrier(2)    # neither writes until both have read

    def order() -> None:
        conn = sqlite3.connect(db, timeout=5)  # one connection per request
        purchase_racy(conn, "crate", pause=both_have_read.wait)
        conn.close()

    threads = [threading.Thread(target=order) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    (stock,) = setup.execute("SELECT stock FROM inventory WHERE item = 'crate'").fetchone()
    return stock


if __name__ == "__main__":
    print(demonstrate(Path("fort-ledger.db")))   # 9, not 8`,
      explanation:
        "Executable. Two threads, each with its own connection, as two web requests would have. The barrier makes the bad schedule happen every time instead of once in a thousand runs: both requests read 10 before either writes. The program prints 9. No exception is raised, so error monitoring would never notice.",
    },
    {
      type: "text",
      content:
        "2. Name the invariant. An invariant is a statement about shared state that must hold after every operation, whatever the timing. For inventory it is: the final stock equals the starting stock minus the quantity of every purchase that reported success, and the stock never goes below zero. Writing the invariant down tells you what to protect and what a test must check. 'No exception was raised' is not part of it; the racy handler raises none.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A race condition rarely fails loudly. The code that loses the update finishes normally and reports success. Only the final state, compared with the number of operations that succeeded, shows the damage.",
    },
    {
      type: "text",
      content:
        "3. Why a lock in your code is not enough. The obvious fix is a threading.Lock around the read and the write. Inside one Python process it works: only one thread at a time can be between the read and the write. But a production service rarely runs as one process. A web server typically starts several worker processes, often on several machines, all talking to the same database. A threading.Lock exists in one process's memory; a request in another worker never sees it. This is the difference between process-local protection, which coordinates threads inside one program, and protection the database enforces for every client, which is what the shared row actually needs.",
    },
    {
      type: "code",
      language: "python",
      code: `import threading

from crate import purchase_racy

_lock = threading.Lock()


def purchase_locked(conn, item: str, qty: int = 1) -> bool:
    # Protects threads in THIS process only. A second worker process,
    # or a second server, has its own _lock and races straight past it.
    with _lock:
        return purchase_racy(conn, item, qty)`,
      explanation:
        "Executable, but insufficient. It passes a single-process test and still loses updates as soon as the service runs more than one worker. Treat a lock like this as a local optimization, never as the guarantee.",
    },
    {
      type: "text",
      content:
        "4. Let the database do the arithmetic. The database is the one component every worker shares, and it can apply a change atomically: as a single indivisible step that no other transaction can interleave with. Instead of reading the stock into Python and writing back a number, send the decision to the database in one statement: subtract the quantity from whatever the stock is at that moment, but only if enough is left. The statement's rowcount reports whether a row matched: 1 means the purchase happened, 0 means there wasn't enough stock (or no such item). In PostgreSQL at its default isolation level, a second UPDATE on the same row waits for the first transaction to finish and then re-checks its WHERE clause against the new value; SQLite allows only one writer at a time. Either way, the two orders end at 8, and when one crate is left, exactly one order gets it.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def purchase(conn: sqlite3.Connection, item: str, qty: int = 1) -> bool:
    """Atomically take qty crates if enough are left. True if taken."""
    with conn:  # commit on success, roll back on an exception
        cursor = conn.execute(
            "UPDATE inventory SET stock = stock - ?"
            " WHERE item = ? AND stock >= ?",
            (qty, item, qty),
        )
    return cursor.rowcount == 1`,
      explanation:
        "Executable. The check (stock >= ?) and the change (stock - ?) happen inside one statement, so no other request can run between them. There is no read in Python to go stale. A CHECK (stock >= 0) constraint on the column is a useful second line of defence: if any code path ever tries to oversell, the database refuses.",
    },
    {
      type: "text",
      content:
        "When the decision genuinely needs several statements, for example reading a customer's credit before reserving stock, keep them in one transaction that locks what it read: SELECT ... FOR UPDATE in PostgreSQL, or BEGIN IMMEDIATE in SQLite, which takes the write lock before the first read. Atomicity covers only what happens inside that one database transaction. If the order also calls a shipping service, that call is outside the boundary; Duplicate Writes: The Phantom POST covered how to make such retries safe, and Correct at the Boundary and The Last Item Problem, later on the trail, go further into invariants that span several rows and requests.",
    },
    {
      type: "text",
      content:
        "5. Verifying it deterministically. A test that simply starts two threads and hopes they collide is a poor test: the bad interleaving is rare, so the racy handler passes almost every run. A useful concurrency test answers five questions. What failure is reproduced? Two orders reading the same stock before either writes. How is it controlled? A barrier in the gap between read and write, so the collision happens on every run. What invariant is checked? Final stock equals start minus successful purchases. Which assertions establish it? The final stock, and the count of calls that returned True. What could mislead? Sharing one connection between the threads, which serializes everything, or replacing the database with a mock, which can't show what the database does with two transactions at once.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3
import threading

import pytest

from crate import purchase


def run_orders(db, count: int, qty: int = 1) -> list[bool]:
    """Run count orders at once, each on its own connection."""
    results: list[bool] = []
    start = threading.Barrier(count)

    def order() -> None:
        conn = sqlite3.connect(db, timeout=5)
        start.wait(timeout=2)                 # release every order together
        results.append(purchase(conn, "crate", qty))
        conn.close()

    threads = [threading.Thread(target=order) for _ in range(count)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=5)
    return results


@pytest.fixture
def db(tmp_path):
    path = tmp_path / "inventory.db"
    conn = sqlite3.connect(path)
    conn.execute("CREATE TABLE inventory (item TEXT PRIMARY KEY,"
                 " stock INTEGER NOT NULL CHECK (stock >= 0))")
    conn.commit()
    yield path, conn
    conn.close()


def stock(conn) -> int:
    return conn.execute("SELECT stock FROM inventory WHERE item = 'crate'").fetchone()[0]


def test_two_orders_both_count(db):
    path, conn = db
    conn.execute("INSERT INTO inventory VALUES ('crate', 10)")
    conn.commit()
    assert run_orders(path, 2) == [True, True]
    assert stock(conn) == 8                   # the invariant, not "no exception"


def test_last_crate_goes_to_exactly_one_order(db):
    path, conn = db
    conn.execute("INSERT INTO inventory VALUES ('crate', 1)")
    conn.commit()
    assert sorted(run_orders(path, 5)) == [False, False, False, False, True]
    assert stock(conn) == 0`,
      explanation:
        "Executable with pytest. Each order has its own connection to a real database file, as separate requests would. The barrier releases the orders together, and the assertions check the invariant: successes and final stock agree. This proves the atomic version correct for these schedules; it can't force the racy version's exact interleaving, because the read and write are inside purchase(). The Proving Grounds tests do that by pausing every order right after its SELECT.",
    },
    {
      type: "text",
      content:
        "6. Debrief. A read-modify-write in application code is only correct when nothing else can run between the read and the write, and in a concurrent service something always can. Write the invariant down, make the database enforce it with an atomic conditional update (or a transaction that locks what it read), and don't mistake a process-local lock for a guarantee. Test by forcing the dangerous interleaving and asserting on final state and success counts, never on the absence of errors.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Decide where the data lives. When many processes change the same row, send the condition and the change to the database in one atomic step, and test the outcome, not the absence of errors.",
    },
  ],
  simulationId: "sim-missing-supply-crate",
  quizId: "quiz-missing-supply-crate",
  tags: ["concurrency", "race-conditions", "lost-updates", "transactions", "sqlite", "pytest"],
  published: true,
  version: 1,
});
