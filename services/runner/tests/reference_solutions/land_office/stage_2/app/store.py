"""Reference for stage 2: the ledger. A natural first version, and a racy one:
its transaction starts deferred, so under a rush every filer reads before any
writes, and all but one find the database locked when they try (stage 3)."""

import sqlite3
from contextlib import closing
from dataclasses import dataclass
from datetime import UTC, datetime

from . import db

SCHEMA = """
CREATE TABLE IF NOT EXISTS claims (
    plot INTEGER PRIMARY KEY,
    prospector TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    filed_at TEXT NOT NULL
);
"""


@dataclass(frozen=True)
class StoredClaim:
    prospector: str
    plot: int
    filed_at: str


class PlotTaken(Exception):
    pass


class KeyReused(Exception):
    pass


class ClaimStore:
    def create_schema(self) -> None:
        with closing(db.connect()) as conn:
            conn.executescript(SCHEMA)

    def file_claim(self, prospector: str, plot: int, idempotency_key: str) -> StoredClaim:
        with closing(db.connect()) as conn:
            conn.execute("BEGIN")
            try:
                row = conn.execute(
                    "SELECT prospector, plot, filed_at FROM claims WHERE idempotency_key = ?",
                    (idempotency_key,),
                ).fetchone()
                if row is not None:
                    conn.execute("ROLLBACK")
                    if (row["prospector"], row["plot"]) != (prospector, plot):
                        raise KeyReused(idempotency_key)
                    return StoredClaim(row["prospector"], row["plot"], row["filed_at"])
                if conn.execute("SELECT 1 FROM claims WHERE plot = ?", (plot,)).fetchone():
                    conn.execute("ROLLBACK")
                    raise PlotTaken(plot)
                filed_at = datetime.now(UTC).isoformat()
                conn.execute(
                    "INSERT INTO claims (plot, prospector, idempotency_key, filed_at)"
                    " VALUES (?, ?, ?, ?)",
                    (plot, prospector, idempotency_key, filed_at),
                )
                conn.execute("COMMIT")
                return StoredClaim(prospector, plot, filed_at)
            except sqlite3.IntegrityError:
                conn.execute("ROLLBACK")
                raise PlotTaken(plot) from None

    def get_claim(self, plot: int) -> StoredClaim | None:
        with closing(db.connect()) as conn:
            row = conn.execute(
                "SELECT prospector, plot, filed_at FROM claims WHERE plot = ?", (plot,)
            ).fetchone()
        return None if row is None else StoredClaim(row["prospector"], row["plot"], row["filed_at"])
