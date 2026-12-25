"""Grading tests for challenge-cross-the-bridge. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import sqlite3

import pytest
from solution import (
    COMPATIBLE,
    PHASES,
    V1,
    V2,
    V3,
    V4,
    Bridge,
    IncompatibleError,
    MigrationError,
    backfill,
    expand,
    mismatches,
)

ORDER = ("original", "expanded", "reconciled", "reads-cut-over", "writes-cut-over", "contracted")
TABLE = {
    "original": {"v1"},
    "expanded": {"v1", "v2"},
    "reconciled": {"v2", "v3"},
    "reads-cut-over": {"v2", "v3"},
    "writes-cut-over": {"v3", "v4"},
    "contracted": {"v4"},
}


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, signal_db REAL)")
    connection.execute("INSERT INTO observations VALUES (1, -12.5), (2, -9.0)")
    yield connection
    connection.close()


def cols(db):
    return [row[1] for row in db.execute("PRAGMA table_info(observations)")]


def raw(db):
    return db.execute("SELECT * FROM observations ORDER BY id").fetchall()


def at(db, phase):
    """A bridge walked to phase with the versions it needs, retiring the rest."""
    bridge = Bridge(db)
    while bridge.phase != phase:
        nxt = ORDER[ORDER.index(bridge.phase) + 1]
        for version in sorted(TABLE[nxt] & TABLE[bridge.phase]):
            if version not in bridge.live:
                bridge.deploy(version)
        for version in sorted(bridge.live - TABLE[nxt]):
            bridge.retire(version)
        if nxt == "reconciled":
            backfill(bridge.db)
        bridge.advance()
    return bridge


def test_cb_versions(db):
    V1.save(db, 3, -4.0)
    V1.update(db, 1, -11.0)
    assert [V1.load(db, i) for i in (1, 2, 3, 99)] == [-11.0, -9.0, -4.0, None]
    expand(db)
    expand(db)  # idempotent
    assert cols(db) == ["id", "signal_db", "signal_strength_db"]
    V2.save(db, 4, -3.5)
    V2.update(db, 2, -8.0)
    assert raw(db)[1:] == [(2, -8.0, -8.0), (3, -4.0, None), (4, -3.5, -3.5)]
    assert V2.load(db, 3) == -4.0 and V3.load(db, 3) is None
    V3.save(db, 5, -1.0)
    V3.update(db, 5, -2.0)
    assert raw(db)[-1] == (5, -2.0, -2.0) and V3.load(db, 5) == -2.0
    V4.save(db, 6, -6.0)
    V4.update(db, 4, -7.0)
    assert raw(db)[-1] == (6, None, -6.0)
    assert V4.load(db, 4) == -7.0 and V2.load(db, 4) == -3.5  # V4 never touches signal_db
    assert V4.load(db, 99) is None


def test_cb_backfill(db):
    expand(db)
    V2.save(db, 3, -3.5)
    assert mismatches(db) == [1, 2]
    assert backfill(db) == 2
    assert backfill(db) == 0
    V1.update(db, 2, -1.0)  # a legacy writer after the backfill
    V1.save(db, 4, -2.0)
    assert mismatches(db) == [2, 4]
    assert V3.load(db, 2) == -9.0  # the new column is silently stale
    assert backfill(db) == 2
    assert mismatches(db) == []
    assert [V3.load(db, i) for i in (1, 2, 3, 4)] == [-12.5, -1.0, -3.5, -2.0]


def test_cb_legacy_update_defect(db):
    bridge = Bridge(db)
    bridge.advance()
    bridge.deploy("v2")
    with pytest.raises(MigrationError):
        bridge.advance()  # V1 still writes only signal_db
    assert bridge.phase == "expanded"
    assert db.execute(
        "SELECT count(*) FROM observations WHERE signal_strength_db IS NULL"
    ).fetchone() == (2,)
    bridge.app("v1").update(db, 1, -20.0)
    bridge.retire("v1")
    with pytest.raises(MigrationError):
        bridge.advance()  # nobody ran the backfill: the gate checks, it doesn't repair
    assert bridge.phase == "expanded"
    assert backfill(db) == 2
    bridge.advance()
    assert bridge.phase == "reconciled" and mismatches(db) == []
    bridge.deploy("v3")
    assert bridge.app("v3").load(db, 1) == -20.0


def test_cb_matrix(db):
    assert tuple(PHASES) == ORDER
    assert {phase: set(versions) for phase, versions in COMPATIBLE.items()} == TABLE
    for phase in ORDER:
        bridge = at(fresh(), phase)
        for version in ("v1", "v2", "v3", "v4"):
            if version in TABLE[phase]:
                bridge.deploy(version)
                assert version in bridge.live
            else:
                with pytest.raises(IncompatibleError):
                    bridge.deploy(version)
                assert version not in bridge.live
    with pytest.raises(ValueError):
        Bridge(db).deploy("v9")


def fresh():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE observations (id INTEGER PRIMARY KEY, signal_db REAL)")
    connection.execute("INSERT INTO observations VALUES (1, -12.5), (2, -9.0)")
    return connection


def test_cb_full_migration(db):
    bridge = Bridge(db)
    bridge.app("v1").save(db, 3, -3.0)
    bridge.advance()
    bridge.deploy("v2")
    bridge.app("v1").update(db, 2, -2.0)
    bridge.app("v2").save(db, 4, -4.0)
    bridge.retire("v1")
    assert backfill(db) == 3
    bridge.advance()
    bridge.deploy("v3")
    bridge.advance()
    bridge.app("v3").update(db, 4, -40.0)
    bridge.retire("v2")
    bridge.advance()
    bridge.deploy("v4")
    bridge.app("v4").save(db, 5, -5.0)
    bridge.retire("v3")
    bridge.advance()
    assert bridge.phase == "contracted" and bridge.live == {"v4"}
    assert cols(db) == ["id", "signal_strength_db"]
    assert [bridge.app("v4").load(db, i) for i in (1, 2, 3, 4, 5)] == [
        -12.5,
        -2.0,
        -3.0,
        -40.0,
        -5.0,
    ]
    with pytest.raises(MigrationError):
        bridge.advance()


def test_cb_gates(db):
    bridge = at(db, "reads-cut-over")
    assert bridge.live == {"v2", "v3"}
    with pytest.raises(MigrationError):
        bridge.advance()  # V2 still reads signal_db
    assert bridge.phase == "reads-cut-over"
    bridge.retire("v2")
    bridge.advance()
    bridge.deploy("v4")
    with pytest.raises(MigrationError):
        bridge.advance()  # V3 still writes signal_db
    assert bridge.phase == "writes-cut-over" and "signal_db" in cols(db)
    with pytest.raises(ValueError):
        bridge.retire("v1")
    with pytest.raises(ValueError):
        bridge.app("v2")
    bridge.retire("v3")
    with pytest.raises(MigrationError):
        bridge.retire("v4")  # someone has to keep serving
    other = at(fresh(), "reconciled")
    other.db.execute("UPDATE observations SET signal_strength_db = 0 WHERE id = 1")
    with pytest.raises(MigrationError):
        other.advance()  # the columns disagree at read cutover
    assert other.phase == "reconciled"


def test_cb_rollback(db):
    bridge = at(db, "writes-cut-over")
    bridge.deploy("v4")
    bridge.app("v4").save(db, 3, -3.0)
    bridge.app("v4").update(db, 1, -1.0)
    with pytest.raises(MigrationError):
        bridge.rollback()  # V4 can't run in reads-cut-over
    assert bridge.phase == "writes-cut-over"
    bridge.retire("v4")
    bridge.rollback()
    assert bridge.phase == "reads-cut-over" and mismatches(db) == []
    bridge.deploy("v2")
    assert [bridge.app("v2").load(db, i) for i in (1, 3)] == [-1.0, -3.0]
    bridge.retire("v3")
    bridge.rollback()
    bridge.rollback()
    assert bridge.phase == "expanded"
    bridge.deploy("v1")
    bridge.retire("v2")
    bridge.rollback()
    assert bridge.phase == "original" and cols(db) == ["id", "signal_db"]
    with pytest.raises(MigrationError):
        bridge.rollback()
    done = at(fresh(), "contracted")
    with pytest.raises(MigrationError):
        done.rollback()
    assert done.phase == "contracted"


def test_cb_validation(db):
    bridge = Bridge(db)
    assert bridge.phase == "original" and bridge.live == {"v1"}
    expanded = fresh()
    expand(expanded)
    with pytest.raises(ValueError):
        Bridge(expanded)
    empty = sqlite3.connect(":memory:")
    with pytest.raises(ValueError):
        Bridge(empty)
    with pytest.raises(IncompatibleError):
        bridge.deploy("v3")
    bridge.advance()
    bridge.deploy("v2")
    with pytest.raises(MigrationError):
        bridge.rollback()  # V2 can't run in the original schema
    assert bridge.phase == "expanded" and "signal_strength_db" in cols(db)
