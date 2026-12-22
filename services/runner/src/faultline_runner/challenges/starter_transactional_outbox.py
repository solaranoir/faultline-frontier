import json
import sqlite3
import uuid


def record_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:
    """Store an observation and its ObservationReceived event; return the event id.

    Tables:
      observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL)
      outbox(position INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE,
             type TEXT NOT NULL, payload TEXT NOT NULL, published_at TEXT)

    - Insert the observation and one outbox row in the same transaction:
      both commit, or neither does. A database error propagates.
    - The outbox row has type "ObservationReceived", published_at NULL, a new
      event_id (str(uuid.uuid4())), and a JSON payload with observation_id,
      station and signal_db.
    - Never leave a transaction open.
    """
    pass


def publish_pending(conn: sqlite3.Connection, broker) -> int:
    """Send unpublished outbox events in position order; return how many were sent.

    - For each pending row, call broker.send(message) with a dict holding
      event_id, type, and the payload's fields; then mark that row published
      (set published_at) and commit before sending the next one.
    - If broker.send raises, stop: leave that event and every later one
      pending, keep the ones already marked, and let the error propagate.
    - Don't hold a transaction open while calling the broker.
    - The same event must always be sent with the same event_id.
    """
    pass
