import json
import math
import sqlite3
import uuid


class InvalidObservation(ValueError):
    """The observation can't be accepted; nothing was stored."""


def receive_observation(conn: sqlite3.Connection, station: str, signal_db: float) -> str:
    """Producer side: validate, then store the observation and its event together.

    Producer tables:
      observations(id INTEGER PRIMARY KEY, station TEXT NOT NULL, signal_db REAL NOT NULL)
      outbox(position INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE,
             type TEXT NOT NULL, payload TEXT NOT NULL, published_at TEXT)

    - station must be a str that isn't blank; it is stored stripped.
    - signal_db must be an int or float (not a bool), finite, from -200 to 50.
    - Anything else raises InvalidObservation before touching the database.
    - One transaction: the observation and an "ObservationReceived" outbox row
      with a new event_id and a JSON payload of observation_id, station and
      signal_db. Return the event_id.
    """
    pass


def publish_pending(conn: sqlite3.Connection, broker) -> int:
    """Relay: send pending events in order, marking each after the broker takes it.

    Call broker.send(message) with event_id, type and the payload's fields.
    Stop at the first failure, leaving that event and later ones pending, and
    let the error propagate. Return how many were sent.
    """
    pass


def consume(conn: sqlite3.Connection, message: dict) -> str:
    """Consumer side: count each observation once for its station.

    Consumer tables:
      processed_events(event_id TEXT PRIMARY KEY, observation_id INTEGER NOT NULL,
                       outcome TEXT NOT NULL)
      counted_observations(observation_id INTEGER PRIMARY KEY)
      station_tallies(station TEXT PRIMARY KEY, observations INTEGER NOT NULL)

    Return "applied", "duplicate" (this event_id was handled before) or
    "already_counted" (a new event_id for an observation already counted;
    record the event_id with that outcome). Marker, identity and tally commit
    together, before returning. Other database errors propagate.
    """
    pass
