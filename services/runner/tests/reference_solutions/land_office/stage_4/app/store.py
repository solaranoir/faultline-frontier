"""Reference for stage 4: the ledger, the bank and a journal.

A filing is recorded in the journal (filings) before the fee is charged, and the
claim after. The bank charge can't share a transaction with either, so:
- the charge's reference is the idempotency key: a retry never charges twice;
- the journal says what was in progress when the office failed: a retry carries
  the filing on, and reconcile() finishes or cancels whatever nobody retried.
"""

from contextlib import closing
from dataclasses import dataclass
from datetime import UTC, datetime

from . import bank, db, faults

SCHEMA = """
CREATE TABLE IF NOT EXISTS claims (
    plot INTEGER PRIMARY KEY,
    prospector TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    filed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS filings (
    idempotency_key TEXT PRIMARY KEY,
    prospector TEXT NOT NULL,
    plot INTEGER NOT NULL UNIQUE,  -- a filing in progress holds its plot
    state TEXT NOT NULL CHECK (state IN ('charging', 'done'))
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
            conn.execute("BEGIN IMMEDIATE")
            try:
                row = conn.execute(
                    "SELECT prospector, plot, state FROM filings WHERE idempotency_key = ?",
                    (idempotency_key,),
                ).fetchone()
                if row is not None and (row["prospector"], row["plot"]) != (prospector, plot):
                    raise KeyReused(idempotency_key)
                if row is not None and row["state"] == "done":
                    conn.execute("ROLLBACK")
                    claim = self.get_claim(plot)
                    assert claim is not None
                    return claim
                if row is None:
                    if conn.execute("SELECT 1 FROM filings WHERE plot = ?", (plot,)).fetchone():
                        raise PlotTaken(plot)
                    conn.execute(
                        "INSERT INTO filings (idempotency_key, prospector, plot, state)"
                        " VALUES (?, ?, ?, 'charging')",
                        (idempotency_key, prospector, plot),
                    )
                conn.execute("COMMIT")
            except BaseException:
                if conn.in_transaction:
                    conn.execute("ROLLBACK")
                raise
        # Outside any transaction: the bank keeps its own books.
        bank.charge(idempotency_key, prospector)
        faults.point("after_fee")
        return self.record(idempotency_key)

    def record(self, idempotency_key: str) -> StoredClaim:
        """Record the claim for a charged filing in the journal. Safe to repeat."""
        with closing(db.connect()) as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT prospector, plot FROM filings WHERE idempotency_key = ?",
                (idempotency_key,),
            ).fetchone()
            conn.execute(
                "INSERT OR IGNORE INTO claims (plot, prospector, idempotency_key, filed_at)"
                " VALUES (?, ?, ?, ?)",
                (row["plot"], row["prospector"], idempotency_key, datetime.now(UTC).isoformat()),
            )
            conn.execute(
                "UPDATE filings SET state = 'done' WHERE idempotency_key = ?", (idempotency_key,)
            )
            conn.execute("COMMIT")
        claim = self.get_claim(row["plot"])
        assert claim is not None
        return claim

    def cancel(self, idempotency_key: str) -> None:
        """Drop a filing that never paid, freeing its plot."""
        with closing(db.connect()) as conn:
            conn.execute(
                "DELETE FROM filings WHERE idempotency_key = ? AND state = 'charging'",
                (idempotency_key,),
            )

    def in_progress(self) -> list[str]:
        with closing(db.connect()) as conn:
            rows = conn.execute(
                "SELECT idempotency_key FROM filings WHERE state = 'charging'"
            ).fetchall()
        return [r[0] for r in rows]

    def get_claim(self, plot: int) -> StoredClaim | None:
        with closing(db.connect()) as conn:
            row = conn.execute(
                "SELECT prospector, plot, filed_at FROM claims WHERE plot = ?", (plot,)
            ).fetchone()
        return None if row is None else StoredClaim(row["prospector"], row["plot"], row["filed_at"])
