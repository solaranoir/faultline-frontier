import json
import sqlite3
import uuid


def record_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:
    event_id = str(uuid.uuid4())
    with conn:  # the observation and its event commit together, or not at all
        cursor = conn.execute(
            "INSERT INTO observations (station, signal_db) VALUES (?, ?)", (station, signal_db)
        )
        payload = {"observation_id": cursor.lastrowid, "station": station, "signal_db": signal_db}
        conn.execute(
            "INSERT INTO outbox (event_id, type, payload) VALUES (?, ?, ?)",
            (event_id, "ObservationReceived", json.dumps(payload)),
        )
    return event_id


def publish_pending(conn: sqlite3.Connection, broker) -> int:
    pending = conn.execute(
        "SELECT position, event_id, type, payload FROM outbox "
        "WHERE published_at IS NULL ORDER BY position"
    ).fetchall()
    sent = 0
    for position, event_id, event_type, payload in pending:
        broker.send({"event_id": event_id, "type": event_type, **json.loads(payload)})
        with conn:  # a crash before this commit means the event is sent again later
            conn.execute(
                "UPDATE outbox SET published_at = datetime('now') WHERE position = ?", (position,)
            )
        sent += 1
    return sent
