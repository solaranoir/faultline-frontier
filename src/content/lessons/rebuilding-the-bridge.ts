import { LessonSchema } from "../../schemas/lesson";

/** Issue 343: the migrations section of Test the Assumptions, expanded into its own lesson. Issue 344 extends it. */
export const rebuildingTheBridgeLesson = LessonSchema.parse({
  id: "lesson-rebuilding-the-bridge",
  slug: "rebuilding-the-bridge",
  title: "Rebuilding the Bridge: Expand-Contract Migrations and Rolling Deployment Compatibility",
  summary:
    "Rename a column while old and new application versions share the database during a rolling deploy. Decide which column is authoritative at every phase, catch the legacy update that silently invalidates a backfill, gate each step on retired writers and reconciliation, and know which rollbacks are still possible.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-cross-the-bridge",
  estimatedMinutes: 35,
  learningObjectives: [
    "Explain why a migration is safe only if every application version that can run at the same time keeps working at every step.",
    "Define the authoritative column and the compatible application versions for each phase of an expand-contract rename.",
    "Show how a legacy writer invalidates a backfilled column, and reconcile before cutting reads over.",
    "Gate each phase on retired writers and verified data, and state which rollbacks remain possible.",
    "Test the supported application and schema combinations, and name what SQLite-based compatibility tests can't show.",
  ],
  prerequisites: [
    "Terms of the Treaty: Service Contracts and Compatibility",
    "Two Clerks, One Ledger: Optimistic Concurrency Control",
    "Leave No Trace: pytest Fixtures and Resource Lifecycle",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The observations table's signal_db column is being renamed to signal_strength_db. The DDL takes a second. The hard part is the hour of the rolling deploy, when old pods that know only signal_db and new pods that know both are writing to the same rows. A migration isn't safe because each statement succeeds; it is safe if every application version that can be running at the same time keeps working at every step, including the steps you may have to undo.",
    },
    {
      type: "text",
      content:
        "1. A backfill that inserts can't see updates. The classic plan is expand-contract: add the new column, deploy code that writes both, backfill old rows, switch reads, then drop the old column. The trap is between the backfill and the read cutover. A backfill written for missing values, WHERE signal_strength_db IS NULL, copies every row once and then reports nothing left to do. But an old pod is still running, and it updates signal_db on a row that was already copied. The new column is now silently stale, and the NULL-only backfill can't see it.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3


def old_save(db, obs_id, value):  # v1: knows only signal_db
    db.execute(
        "INSERT INTO observations (id, signal_db) VALUES (?, ?)",
        (obs_id, value),
    )


def old_update(db, obs_id, value):
    db.execute(
        "UPDATE observations SET signal_db = ? WHERE id = ?",
        (value, obs_id),
    )


def dual_update(db, obs_id, value):  # v2 and v3 write both columns
    db.execute(
        "UPDATE observations SET signal_db = ?, signal_strength_db = ?"
        " WHERE id = ?",
        (value, value, obs_id),
    )


def read_old(db, obs_id):
    return db.execute(
        "SELECT signal_db FROM observations WHERE id = ?", (obs_id,)
    ).fetchone()[0]


def read_new(db, obs_id):
    return db.execute(
        "SELECT signal_strength_db FROM observations WHERE id = ?",
        (obs_id,),
    ).fetchone()[0]


def expand(db):
    db.execute(
        "ALTER TABLE observations ADD COLUMN signal_strength_db REAL"
    )


def backfill_nulls(db):  # the version that only handles inserts
    return db.execute(
        "UPDATE observations SET signal_strength_db = signal_db "
        "WHERE signal_strength_db IS NULL"
    ).rowcount


def backfill(db):  # catches rows a legacy writer changed
    return db.execute(
        "UPDATE observations SET signal_strength_db = signal_db "
        "WHERE signal_strength_db IS NOT signal_db"
    ).rowcount


def mismatches(db):
    return [
        row[0]
        for row in db.execute(
            "SELECT id FROM observations"
            " WHERE signal_strength_db IS NOT signal_db ORDER BY id"
        )
    ]


def fresh():
    db = sqlite3.connect(":memory:")
    db.execute(
        "CREATE TABLE observations (id INTEGER PRIMARY KEY, signal_db REAL)"
    )
    old_save(db, 1, -12.5)
    old_save(db, 2, -9.0)
    return db`,
      explanation:
        "Old code knows only signal_db; dual-writing code updates both columns in one statement. backfill compares the columns (IS NOT, which treats NULL as a value) instead of looking only for NULLs, and mismatches lists the rows that still disagree.",
    },
    {
      type: "code",
      language: "python",
      code: `from migration import (
    backfill,
    backfill_nulls,
    dual_update,
    expand,
    fresh,
    mismatches,
    old_update,
    read_new,
)


def test_a_legacy_update_invalidates_the_backfill():
    db = fresh()
    expand(db)
    assert backfill_nulls(db) == 2  # both rows copied: looks finished
    old_update(db, 1, -20.0)  # a v1 pod is still running
    assert read_new(db, 1) == -12.5  # the new column is silently stale
    assert (
        backfill_nulls(db) == 0
    )  # and the NULL-only backfill can't see it
    assert mismatches(db) == [1]
    db.close()


def test_reconcile_after_the_legacy_writers_are_gone():
    db = fresh()
    expand(db)
    backfill(db)
    old_update(db, 2, -1.0)  # before v1 is retired
    assert backfill(db) == 1  # IS NOT catches changed rows too
    assert mismatches(db) == []  # the gate before cutting reads over
    dual_update(db, 2, -2.0)  # v2 keeps both columns equal from now on
    assert mismatches(db) == [] and read_new(db, 2) == -2.0
    db.close()`,
      explanation:
        "The first test is the defect: backfill reports two rows done, a legacy update changes row 1, and a reader of the new column gets -12.5 instead of -20.0. The second shows the fix: retire the legacy writer, run a backfill that compares columns, and require zero mismatches before anything reads the new column.",
    },
    {
      type: "text",
      content:
        "2. One authoritative column per phase. At every moment, exactly one column holds the truth, and the compatible versions follow from it. Original: signal_db, read and written by v1. Expanded: still signal_db; v1 and v2 run, and v2 writes both and reads signal_db. Reconciled: v1 is retired, the backfill is verified, and v2 and v3 run; v3 still writes both but reads signal_strength_db. Reads cut over: signal_strength_db is authoritative, and both columns stay equal because every running version writes both. Writes cut over: v2 is retired, and v4 writes only the new column. Contracted: v3 is retired and signal_db is dropped. Each step needs one version that runs on both sides of it, or the deploy has a gap.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

PHASES = [
    "original",
    "expanded",
    "reconciled",
    "reads-cut-over",
    "writes-cut-over",
    "contracted",
]
SUPPORTED = {
    "original": {"v1"},
    "expanded": {"v1", "v2"},  # signal_db authoritative; v2 dual-writes
    "reconciled": {"v2", "v3"},  # v1 retired, backfill verified
    "reads-cut-over": {
        "v2",
        "v3",
    },  # signal_strength_db authoritative; both still dual-write
    "writes-cut-over": {"v3", "v4"},  # v4 writes only the new column
    "contracted": {"v4"},  # signal_db dropped
}
READS = {
    "v1": "signal_db",
    "v2": "signal_db",
    "v3": "signal_strength_db",
    "v4": "signal_strength_db",
}
WRITES = {
    "v1": {"signal_db"},
    "v2": {"signal_db", "signal_strength_db"},
    "v3": {"signal_db", "signal_strength_db"},
    "v4": {"signal_strength_db"},
}
COLUMNS = {"original": {"signal_db"}, "contracted": {"signal_strength_db"}}


@pytest.mark.parametrize("phase", PHASES)
@pytest.mark.parametrize("version", sorted(READS))
def test_every_supported_pair_can_read_and_write(phase, version):
    columns = COLUMNS.get(phase, {"signal_db", "signal_strength_db"})
    works = READS[version] in columns and WRITES[version] <= columns
    if version in SUPPORTED[phase]:
        assert works  # the schema has what it needs


def test_neighbouring_phases_share_a_version():
    for before, after in zip(PHASES, PHASES[1:], strict=False):
        assert SUPPORTED[before] & SUPPORTED[after], (
            f"no version spans {before} -> {after}"
        )`,
      explanation:
        "The matrix is data, so it can be tested: every supported version finds the columns it reads and writes, and every neighbouring pair of phases shares a version. Adding a phase without a bridging version fails the second test.",
    },
    {
      type: "text",
      content:
        "3. Gates, and how far back you can go. Each step has a gate that checks instead of hoping. Before reconciling: no v1 running. Before cutting reads over: zero mismatches. Before cutting writes over: no v2 (it reads signal_db). Before contracting: no v3 (it writes signal_db). Rollback is possible until it isn't. From reads-cut-over you can step back freely, because every version still writes both columns. Once v4 writes only the new column, signal_db goes stale, so stepping back means copying the new column into the old one first. After the old column is dropped, there is nothing to roll back to: restoring from backup is a different, slower operation, which is why contraction waits until the new version has been stable for a while.",
    },
    {
      type: "code",
      language: "python",
      code: `from migration import backfill, expand, fresh, read_old


def test_rolling_back_after_new_only_writes_needs_a_reverse_copy():
    db = fresh()
    expand(db)
    backfill(db)
    db.execute(
        "UPDATE observations SET signal_strength_db = -3.0 WHERE id = 1"
    )  # a v4 write
    assert read_old(db, 1) == -12.5  # v2 after a rollback would read this
    db.execute(
        "UPDATE observations SET signal_db = signal_strength_db "
        "WHERE signal_db IS NOT signal_strength_db"
    )
    assert read_old(db, 1) == -3.0
    db.close()


def test_after_contraction_there_is_nothing_to_roll_back_to():
    db = fresh()
    expand(db)
    backfill(db)
    db.execute("ALTER TABLE observations DROP COLUMN signal_db")
    columns = [
        row[1] for row in db.execute("PRAGMA table_info(observations)")
    ]
    assert columns == [
        "id",
        "signal_strength_db",
    ]  # v1 and v2 can't start: restore from backup
    db.close()`,
      explanation:
        "Rolling back past writes-cut-over without the reverse copy would let v2 read a stale value. After contraction, the old schema is simply gone.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "What SQLite tests can't show. These tests run every version against one in-memory database on one connection, so they prove the logic of the matrix, not production behaviour. They don't show locking during ALTER TABLE on a large table, replication lag between primary and replicas, long-running transactions that started before a step, or concurrent writers racing a backfill (batch it and re-check, as the reconciliation gate does). They also share a transaction: a failing migration step inside `with connection:` rolls back the test's own uncommitted application writes, which a separate application connection wouldn't. Run the matrix against the real database engine in CI before trusting it.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Cross the Bridge, a graded challenge in the Proving Grounds. Implement four application versions, expand, a comparing backfill and mismatches, and a Bridge that deploys only compatible versions, advances one phase at a time behind its gates, and rolls back only where data allows. Every refused step must change nothing.",
    },
    {
      type: "text",
      content:
        "4. Debrief. Write down the authoritative column for each phase and derive the compatible versions from it. Expect legacy writers to update rows you have already backfilled, and reconcile by comparison, not by looking for NULLs. Gate each step on what is running and what the data says, and know the last point a rollback is cheap. The Two-Version Frontier, later on the trail, extends this from one column to schema and event evolution across services.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How would you rename a column with zero downtime? Expand-contract: add the new column; deploy code that writes both and still reads the old; retire every version that writes only the old column; backfill by comparing the columns and verify zero mismatches; switch reads; stop writing the old column once no running version reads it; drop it last. Follow-up: what breaks if you backfill too early? An old writer updates the old column after the copy, and the new column is silently stale. Reconcile after the last legacy writer is gone, and gate the read switch on zero mismatches.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A migration is a sequence of states that must each support every running version. Test the states and the transitions, including the rollbacks, not just the DDL.",
    },
  ],
  simulationId: "sim-rebuilding-the-bridge",
  quizId: "quiz-rebuilding-the-bridge",
  tags: ["migrations", "expand-contract", "rolling-deploys", "compatibility", "distributed-systems"],
  published: true,
  version: 1,
});
