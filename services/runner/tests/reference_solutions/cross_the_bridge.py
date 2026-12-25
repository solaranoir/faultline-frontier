"""Cross the Bridge: rename signal_db to signal_strength_db while old and new code both run."""

import sqlite3

PHASES = ("original", "expanded", "reconciled", "reads-cut-over", "writes-cut-over", "contracted")

# Which application versions may run against each phase, and which column is authoritative.
COMPATIBLE = {
    "original": {"v1"},
    "expanded": {"v1", "v2"},
    "reconciled": {"v2", "v3"},
    "reads-cut-over": {"v2", "v3"},
    "writes-cut-over": {"v3", "v4"},
    "contracted": {"v4"},
}
AUTHORITATIVE = {
    "original": "signal_db",
    "expanded": "signal_db",
    "reconciled": "signal_db",
    "reads-cut-over": "signal_strength_db",
    "writes-cut-over": "signal_strength_db",
    "contracted": "signal_strength_db",
}


class MigrationError(Exception):
    """A phase change was refused; nothing changed."""


class IncompatibleError(Exception):
    """This application version can't run against the current phase."""


def _one(db, sql, obs_id):
    row = db.execute(sql, (obs_id,)).fetchone()
    return None if row is None else row[0]


class V1:
    """Knows only signal_db."""

    @staticmethod
    def save(db, obs_id, value):
        db.execute("INSERT INTO observations (id, signal_db) VALUES (?, ?)", (obs_id, value))

    @staticmethod
    def update(db, obs_id, value):
        db.execute("UPDATE observations SET signal_db = ? WHERE id = ?", (value, obs_id))

    @staticmethod
    def load(db, obs_id):
        return _one(db, "SELECT signal_db FROM observations WHERE id = ?", obs_id)


class V2:
    """Writes both columns; reads signal_db, still authoritative while V1 may write."""

    @staticmethod
    def save(db, obs_id, value):
        db.execute(
            "INSERT INTO observations (id, signal_db, signal_strength_db) VALUES (?, ?, ?)",
            (obs_id, value, value),
        )

    @staticmethod
    def update(db, obs_id, value):
        db.execute(
            "UPDATE observations SET signal_db = ?, signal_strength_db = ? WHERE id = ?",
            (value, value, obs_id),
        )

    @staticmethod
    def load(db, obs_id):
        return _one(db, "SELECT signal_db FROM observations WHERE id = ?", obs_id)


class V3(V2):
    """Writes both columns; reads signal_strength_db."""

    @staticmethod
    def load(db, obs_id):
        return _one(db, "SELECT signal_strength_db FROM observations WHERE id = ?", obs_id)


class V4:
    """Knows only signal_strength_db."""

    @staticmethod
    def save(db, obs_id, value):
        db.execute(
            "INSERT INTO observations (id, signal_strength_db) VALUES (?, ?)", (obs_id, value)
        )

    @staticmethod
    def update(db, obs_id, value):
        db.execute("UPDATE observations SET signal_strength_db = ? WHERE id = ?", (value, obs_id))

    @staticmethod
    def load(db, obs_id):
        return _one(db, "SELECT signal_strength_db FROM observations WHERE id = ?", obs_id)


VERSIONS = {"v1": V1, "v2": V2, "v3": V3, "v4": V4}


def columns(db):
    return [row[1] for row in db.execute("PRAGMA table_info(observations)")]


def expand(db):
    if "signal_strength_db" not in columns(db):
        db.execute("ALTER TABLE observations ADD COLUMN signal_strength_db REAL")


def backfill(db):
    """Copy signal_db into every row where the new column differs (NULL or overwritten by V1)."""
    return db.execute(
        "UPDATE observations SET signal_strength_db = signal_db "
        "WHERE signal_strength_db IS NOT signal_db"
    ).rowcount


def mismatches(db):
    rows = db.execute(
        "SELECT id FROM observations WHERE signal_strength_db IS NOT signal_db ORDER BY id"
    )
    return [row[0] for row in rows]


class Bridge:
    """Walks the migration one phase at a time; refuses any step that would break a live version."""

    def __init__(self, db: sqlite3.Connection) -> None:
        if columns(db) != ["id", "signal_db"]:
            raise ValueError("expected observations(id, signal_db)")
        self.db = db
        self.phase = "original"
        self.live = {"v1"}

    def app(self, version):
        if version not in self.live:
            raise ValueError(f"{version} isn't running")
        return VERSIONS[version]

    def deploy(self, version):
        if version not in VERSIONS:
            raise ValueError(f"unknown version {version!r}")
        if version not in COMPATIBLE[self.phase]:
            raise IncompatibleError(f"{version} can't run in phase {self.phase}")
        self.live.add(version)

    def retire(self, version):
        if version not in self.live:
            raise ValueError(f"{version} isn't running")
        if len(self.live) == 1:
            raise MigrationError("retiring the last running version would leave no application")
        self.live.remove(version)

    def advance(self):
        index = PHASES.index(self.phase)
        if index == len(PHASES) - 1:
            raise MigrationError("already contracted")
        target = PHASES[index + 1]
        blocking = sorted(self.live - COMPATIBLE[target])
        if blocking:
            raise MigrationError(f"retire {blocking} before {target}")
        if target in ("reconciled", "reads-cut-over") and mismatches(self.db):
            raise MigrationError("columns disagree: run backfill and check again")
        with self.db:
            if target == "expanded":
                expand(self.db)
            elif target == "contracted":
                self.db.execute("ALTER TABLE observations DROP COLUMN signal_db")
        self.phase = target

    def rollback(self):
        index = PHASES.index(self.phase)
        if self.phase == "contracted":
            raise MigrationError("signal_db is gone; restore from backup instead")
        if index == 0:
            raise MigrationError("nothing to roll back")
        target = PHASES[index - 1]
        blocking = sorted(self.live - COMPATIBLE[target])
        if blocking:
            raise MigrationError(f"retire {blocking} before rolling back to {target}")
        with self.db:
            if self.phase == "writes-cut-over":
                # V4 wrote only the new column: copy it back before anything reads signal_db.
                self.db.execute(
                    "UPDATE observations SET signal_db = signal_strength_db "
                    "WHERE signal_db IS NOT signal_strength_db"
                )
            elif self.phase == "expanded":
                self.db.execute("ALTER TABLE observations DROP COLUMN signal_strength_db")
        self.phase = target
