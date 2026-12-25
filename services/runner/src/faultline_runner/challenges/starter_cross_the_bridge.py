"""Cross the Bridge: rename signal_db to signal_strength_db while old and new code both run.

Contract:

PHASES, in order: original, expanded, reconciled, reads-cut-over, writes-cut-over, contracted.
COMPATIBLE[phase] is the set of application versions that may run in it, and
AUTHORITATIVE[phase] the column that holds the truth (both are given below).

V1..V4 each have save(db, id, value), update(db, id, value) and load(db, id), which
returns None when there is no such row.
    V1 reads and writes signal_db only.
    V2 writes both columns and reads signal_db.
    V3 writes both columns and reads signal_strength_db.
    V4 reads and writes signal_strength_db only.

expand(db) adds signal_strength_db REAL if it isn't there yet.
backfill(db) copies signal_db into every row where the new column differs (NULL, or
    left behind by a V1 update) and returns how many rows changed.
mismatches(db) lists, in id order, the ids whose two columns differ.

Bridge(db): ValueError unless observations has exactly (id, signal_db). Starts in
"original" with live == {"v1"}.
    deploy(version): ValueError for an unknown version; IncompatibleError if it isn't
        in COMPATIBLE[phase].
    retire(version): ValueError if it isn't live; MigrationError if it is the last one.
    app(version): the class for a live version (ValueError otherwise).
    advance(): move to the next phase, or raise MigrationError and change nothing.
        Refuse if any live version isn't compatible with the next phase.
        expanded: expand. reconciled and reads-cut-over: refuse if anything
        mismatches (advance checks; running backfill is the operator's job).
        contracted: drop signal_db. Refuse to go past contracted.
    rollback(): move to the previous phase, or raise MigrationError and change nothing.
        Refuse from contracted (the column is gone) and from original, and if a live
        version isn't compatible with the previous phase. Leaving writes-cut-over
        copies signal_strength_db back into signal_db where they differ; leaving
        expanded drops signal_strength_db.
Each phase change runs in one transaction.
"""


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



class V1:
    @staticmethod
    def save(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def update(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def load(db, obs_id):
        raise NotImplementedError


class V2:
    @staticmethod
    def save(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def update(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def load(db, obs_id):
        raise NotImplementedError


class V3:
    @staticmethod
    def save(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def update(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def load(db, obs_id):
        raise NotImplementedError


class V4:
    @staticmethod
    def save(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def update(db, obs_id, value):
        raise NotImplementedError

    @staticmethod
    def load(db, obs_id):
        raise NotImplementedError


VERSIONS = {"v1": V1, "v2": V2, "v3": V3, "v4": V4}


def expand(db):
    raise NotImplementedError


def backfill(db):
    raise NotImplementedError


def mismatches(db):
    raise NotImplementedError


class Bridge:
    def __init__(self, db: sqlite3.Connection) -> None:
        raise NotImplementedError

    def app(self, version):
        raise NotImplementedError

    def deploy(self, version):
        raise NotImplementedError

    def retire(self, version):
        raise NotImplementedError

    def advance(self):
        raise NotImplementedError

    def rollback(self):
        raise NotImplementedError
