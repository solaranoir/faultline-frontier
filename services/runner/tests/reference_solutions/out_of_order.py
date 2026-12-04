"""Reference solution for challenge-out-of-order."""

import json


def parse(body: str) -> tuple[dict | None, str | None]:
    try:
        event = json.loads(body)
    except ValueError as error:
        return None, f"malformed JSON: {error}"
    if not isinstance(event, dict):
        return None, "body is not a JSON object"
    if not isinstance(event.get("entity"), str) or not isinstance(event.get("status"), str):
        return None, "entity and status must be strings"
    version = event.get("version")
    if not isinstance(version, int) or isinstance(version, bool):
        return None, "version must be an integer"
    return event, None


class Projection:
    def __init__(self, connect):
        self.connect = connect

    def handle(self, message: dict) -> str:
        message_id, body = message["message_id"], message["body"]
        event, reason = parse(body)
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")
            try:
                seen = db.execute(
                    "SELECT 1 FROM processed WHERE message_id = ?", (message_id,)
                ).fetchone()
                if seen:
                    db.execute("ROLLBACK")
                    return "duplicate"
                db.execute("INSERT INTO processed VALUES (?)", (message_id,))
                if event is None:
                    db.execute(
                        "INSERT INTO dead_letters VALUES (?, ?, ?)", (message_id, body, reason)
                    )
                    outcome = "quarantined"
                else:
                    applied = db.execute(
                        "INSERT INTO entities VALUES (?, ?, ?) ON CONFLICT (entity) DO UPDATE "
                        "SET version = excluded.version, status = excluded.status "
                        "WHERE excluded.version > entities.version",
                        (event["entity"], event["version"], event["status"]),
                    ).rowcount
                    if applied:
                        db.execute(
                            "INSERT INTO changes (entity, version, status) VALUES (?, ?, ?)",
                            (event["entity"], event["version"], event["status"]),
                        )
                    outcome = "applied" if applied else "stale"
                db.execute("COMMIT")
                return outcome
            except BaseException:
                if db.in_transaction:
                    db.execute("ROLLBACK")
                raise
        finally:
            db.close()

    def state(self) -> dict:
        db = self.connect()
        try:
            rows = db.execute("SELECT entity, version, status FROM entities").fetchall()
        finally:
            db.close()
        return {entity: {"version": v, "status": s} for entity, v, s in rows}
