"""The claims ledger.

Stage 2: keep claims in SQLite. One owner per plot, enforced by the database, not
only by your code. A filing carries an idempotency key: the same filing retried
gets the same answer and never a second claim.

Stage 3: many filings arrive at once. Make sure exactly one wins each plot.
"""

from . import db


class ClaimStore:
    def __init__(self, path: str | None = None) -> None:
        self.path = path

    def create_schema(self) -> None:
        # TODO: tables and constraints.
        raise NotImplementedError

    def file_claim(self, prospector: str, plot: int, idempotency_key: str):
        # TODO
        raise NotImplementedError

    def get_claim(self, plot: int):
        # TODO
        raise NotImplementedError


__all__ = ["ClaimStore", "db"]
