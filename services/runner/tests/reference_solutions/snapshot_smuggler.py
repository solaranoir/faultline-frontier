"""Reference solution for challenge-snapshot-smuggler."""


class Projection:
    def __init__(self, store):
        self.store = store

    def apply_event(self, event: dict) -> str:
        if event.get("op") == "delete":
            record = {"version": event["version"], "deleted": True}
        else:
            record = {"version": event["version"], "balance": event["balance"]}
        while True:
            current = self.store.get(event["id"])
            expected = None if current is None else current["version"]
            if expected is not None and event["version"] <= expected:
                return "stale"
            if self.store.put_if_version(event["id"], expected, record):
                return "applied"
            # another writer changed the record between our read and write: decide again

    def load_snapshot(self, snapshot: dict) -> dict:
        return {
            entity_id: self.apply_event({"id": entity_id, **row})
            for entity_id, row in snapshot.items()
        }

    def state(self) -> dict:
        return {
            entity_id: {"version": record["version"], "balance": record["balance"]}
            for entity_id, record in self.store.items()
            if not record.get("deleted")
        }
