# The store is provided by the tests. Its interface:
#
#   store.get(entity_id) -> dict | None
#       A copy of the stored record, or None. A record is either
#       {"version": 5, "balance": 120} or a tombstone {"version": 7, "deleted": True}.
#   store.put_if_version(entity_id, expected_version, record) -> bool
#       Writes record only if the stored version is still expected_version
#       (None means "no record yet"). Returns False, writing nothing, if another
#       writer got there first.
#   store.items() -> list[tuple[str, dict]]
#       Copies of every stored record, tombstones included.


class Projection:
    def __init__(self, store):
        self.store = store

    def apply_event(self, event: dict) -> str:
        """Apply one change event and return "applied" or "stale".

        An upsert looks like {"id": "A", "version": 5, "balance": 120}; a delete
        looks like {"id": "A", "version": 7, "op": "delete"}. Apply it only if
        its version is strictly newer than the stored record's (or there is no
        record). A delete stores a tombstone, so an older upsert arriving later
        cannot bring the record back. Several threads may call this at once:
        if put_if_version returns False, read again and decide again.
        """
        pass

    def load_snapshot(self, snapshot: dict) -> dict:
        """Load an initial snapshot, {"A": {"version": 4, "balance": 100}, ...}.

        Stream events may have been applied before, during, or after the
        snapshot load. Apply each row by the same rule as apply_event, and
        return {entity_id: "applied" or "stale"}.
        """
        pass

    def state(self) -> dict:
        """Return {entity_id: {"version": ..., "balance": ...}}, without deleted records."""
        pass
