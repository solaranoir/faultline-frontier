"""Recovery after a failure.

Stage 4: filing a claim charges a fee and records the claim. A crash can land
between the two. Make sure a prospector is never charged without a claim, or given
a claim without paying, and that running recovery twice changes nothing more.
"""

from .store import ClaimStore


def reconcile(store: ClaimStore) -> int:
    """Repair what a crash left half done. Returns how many filings it repaired."""
    # TODO
    raise NotImplementedError
