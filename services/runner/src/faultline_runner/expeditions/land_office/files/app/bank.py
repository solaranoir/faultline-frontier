"""The Territorial Bank, where filing fees are paid. Read-only: supplied by the expedition.

The bank keeps its own books in its own database. Nothing you write to the Land
Office's ledger can share a transaction with a charge: if the office fails between
the two, one happens without the other.

Charges are idempotent by reference: charging a reference that was already charged
takes no more money. Give each filing a reference that a retry of it will repeat.
"""

import os
import sqlite3
from dataclasses import dataclass

FILING_FEE = 10  # dollars, per claim

DEFAULT_PATH = "/tmp/work/bank.db"


@dataclass(frozen=True)
class Charge:
    reference: str
    prospector: str
    amount: int
    refunded: bool


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(
        os.environ.get("LAND_OFFICE_BANK", DEFAULT_PATH), timeout=5.0, isolation_level=None
    )
    conn.execute(
        "CREATE TABLE IF NOT EXISTS charges (reference TEXT PRIMARY KEY, prospector TEXT NOT NULL,"
        " amount INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0)"
    )
    return conn


def charge(reference: str, prospector: str, amount: int = FILING_FEE) -> None:
    """Take `amount` from the prospector, once per reference."""
    conn = _connect()
    try:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(
            "SELECT prospector, amount FROM charges WHERE reference = ?", (reference,)
        ).fetchone()
        if row is None:
            conn.execute(
                "INSERT INTO charges (reference, prospector, amount) VALUES (?, ?, ?)",
                (reference, prospector, amount),
            )
        elif tuple(row) != (prospector, amount):
            conn.execute("ROLLBACK")
            raise ValueError(f"reference {reference!r} was already used for a different charge")
        conn.execute("COMMIT")
    finally:
        conn.close()


def refund(reference: str) -> None:
    """Give a charge back. Refunding twice, or a reference never charged, does nothing."""
    conn = _connect()
    try:
        conn.execute("UPDATE charges SET refunded = 1 WHERE reference = ?", (reference,))
    finally:
        conn.close()


def charged(reference: str) -> bool:
    """Whether the reference holds a charge that hasn't been refunded."""
    conn = _connect()
    try:
        row = conn.execute(
            "SELECT 1 FROM charges WHERE reference = ? AND refunded = 0", (reference,)
        ).fetchone()
        return row is not None
    finally:
        conn.close()


def charges() -> list[Charge]:
    """Every charge, oldest first."""
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT reference, prospector, amount, refunded FROM charges ORDER BY rowid"
        ).fetchall()
        return [Charge(r[0], r[1], r[2], bool(r[3])) for r in rows]
    finally:
        conn.close()
