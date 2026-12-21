import sqlite3


def handle_shipment(conn: sqlite3.Connection, event: dict) -> bool:
    with conn:
        recorded = conn.execute(
            "INSERT INTO processed_events (event_id) VALUES (?) ON CONFLICT (event_id) DO NOTHING",
            (event["event_id"],),
        )
        if recorded.rowcount == 0:
            return False
        changed = conn.execute(
            "UPDATE stock SET crates = crates + ? WHERE outpost = ?",
            (event["crates"], event["outpost"]),
        )
        if changed.rowcount != 1:
            raise KeyError(event["outpost"])
    return True
