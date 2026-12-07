"""Reference for stage 4: finish what was paid for, cancel what wasn't."""

from . import bank
from .store import ClaimStore


def reconcile(store: ClaimStore) -> int:
    repaired = 0
    for key in store.in_progress():
        if bank.charged(key):
            store.record(key)
        else:
            store.cancel(key)
        repaired += 1
    return repaired
