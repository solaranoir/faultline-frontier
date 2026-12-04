"""Reference solution for challenge-vanishing-checkpoint: the effect, the
dedupe record, and the checkpoint commit in one transaction per event."""


def _invalid(event: dict) -> str | None:
    for key in ("event_id", "account"):
        value = event.get(key)
        if not isinstance(value, str) or not value:
            return f"{key} must be a non-empty string"
    amount = event.get("amount")
    if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
        return "amount must be a positive integer"
    return None


class CheckpointProcessor:
    def __init__(self, connect, crash):
        self.connect = connect
        self.crash = crash

    def run(self, events: list[dict]) -> None:
        db = self.connect()
        try:
            (done,) = db.execute("SELECT last_offset FROM progress WHERE id = 1").fetchone()
            for event in sorted(events, key=lambda e: e["offset"]):
                offset = event["offset"]
                if offset <= done:
                    continue
                db.execute("BEGIN IMMEDIATE")
                try:
                    reason = _invalid(event)
                    if reason:
                        db.execute(
                            "INSERT OR IGNORE INTO quarantine VALUES (?, ?, ?)",
                            (offset, str(event.get("event_id")), reason),
                        )
                    else:
                        fresh = db.execute(
                            "INSERT OR IGNORE INTO applied VALUES (?)", (event["event_id"],)
                        ).rowcount
                        if fresh:
                            db.execute(
                                "INSERT INTO balances VALUES (?, ?) ON CONFLICT (account) "
                                "DO UPDATE SET amount = amount + excluded.amount",
                                (event["account"], event["amount"]),
                            )
                    db.execute("UPDATE progress SET last_offset = ? WHERE id = 1", (offset,))
                    self.crash("before_commit", offset)
                except BaseException:
                    db.execute("ROLLBACK")
                    raise
                db.execute("COMMIT")
                done = offset
                self.crash("after_effect", offset)
                self.crash("after_checkpoint", offset)
        finally:
            db.close()
