import json
import math
import sqlite3
import uuid


class InvalidObservation(ValueError):
    """The observation can't be accepted; nothing was stored."""


def receive_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:
    if not isinstance(station, str) or not station.strip():
        raise InvalidObservation("station must be a non-blank string")
    if isinstance(signal_db, bool) or not isinstance(signal_db, (int, float)):
        raise InvalidObservation("signal_db must be a number")
    if not math.isfinite(signal_db) or not -200 <= signal_db <= 50:
        raise InvalidObservation("signal_db must be finite, from -200 to 50")
    station = station.strip()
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


def consume(conn: sqlite3.Connection, message: dict) -> str:
    with conn:  # marker, business identity and tally commit together
        marked = conn.execute(
            "INSERT INTO processed_events (event_id, observation_id, outcome) "
            "VALUES (?, ?, 'applied') ON CONFLICT (event_id) DO NOTHING",
            (message["event_id"], message["observation_id"]),
        )
        if marked.rowcount == 0:
            return "duplicate"  # this delivery was already handled
        counted = conn.execute(
            "INSERT INTO counted_observations (observation_id) VALUES (?) "
            "ON CONFLICT (observation_id) DO NOTHING",
            (message["observation_id"],),
        )
        if counted.rowcount == 0:  # a new event for an operation already done
            conn.execute(
                "UPDATE processed_events SET outcome = 'already_counted' WHERE event_id = ?",
                (message["event_id"],),
            )
            return "already_counted"
        conn.execute(
            "INSERT INTO station_tallies (station, observations) VALUES (?, 1) "
            "ON CONFLICT (station) DO UPDATE SET observations = observations + 1",
            (message["station"],),
        )
    return "applied"
