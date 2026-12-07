"""Recovery after a failure.

Stage 4: filing a claim charges a fee at the bank and records the claim. A crash
can land between the two. Make sure nobody ends up charged without a claim, or
holding a claim they didn't pay for, and that running recovery again changes
nothing more.
"""

from . import bank
from .store import ClaimStore


def reconcile(store: ClaimStore) -> int:
    """Repair what a crash left half done. Return how many filings it repaired."""
    # TODO
    raise NotImplementedError


__all__ = ["bank", "reconcile"]
