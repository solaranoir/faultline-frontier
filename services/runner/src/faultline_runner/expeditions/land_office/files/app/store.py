"""The claims ledger.

Stage 2: keep claims in SQLite, in a table named claims with (at least) a plot
column and a prospector column. One owner per plot, enforced by the database, not
only by your code. Every filing carries an idempotency key: the same filing
retried gets the same answer and never a second claim.

Stage 3: many filings arrive at once. Make sure exactly one wins each plot.

Stage 4: a filing also pays its fee at the bank (app/bank.py).
"""

from dataclasses import dataclass

from . import db


@dataclass(frozen=True)
class StoredClaim:
    prospector: str
    plot: int
    filed_at: str  # ISO 8601, recorded when the claim was filed


class PlotTaken(Exception):
    """Another prospector holds the plot. The office answers 409."""


class KeyReused(Exception):
    """The idempotency key was already used for a different filing. The office answers 409."""


class ClaimStore:
    """The office's ledger. Calls arrive from many threads at once: open a new
    connection (db.connect()) for each call, never share one."""

    def create_schema(self) -> None:
        """Create the tables and constraints. Runs at every startup, so make it safe to repeat."""
        # TODO
        raise NotImplementedError

    def file_claim(self, prospector: str, plot: int, idempotency_key: str) -> StoredClaim:
        """File a claim and return it. A retried key returns the original claim.

        Raise PlotTaken if someone else holds the plot, KeyReused if the key was
        used for a different filing.
        """
        # TODO
        raise NotImplementedError

    def get_claim(self, plot: int) -> StoredClaim | None:
        """The claim on a plot, or None if nobody holds it."""
        # TODO
        raise NotImplementedError


__all__ = ["ClaimStore", "KeyReused", "PlotTaken", "StoredClaim", "db"]
