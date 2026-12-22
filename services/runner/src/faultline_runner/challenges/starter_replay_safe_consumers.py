import sqlite3


def handle_observation_received(conn: sqlite3.Connection, event: dict) -> str:
    """Count one radio observation for its station, exactly once.

    event: {"event_id": str, "type": "ObservationReceived",
            "observation_id": int, "station": str, "signal_db": float}

    Tables:
      processed_events(event_id TEXT PRIMARY KEY, observation_id INTEGER NOT NULL,
                       outcome TEXT NOT NULL)
      counted_observations(observation_id INTEGER PRIMARY KEY)
      station_tallies(station TEXT PRIMARY KEY CHECK (length(station) > 0),
                      observations INTEGER NOT NULL)

    In one transaction, committed before returning:
    - event_id already in processed_events: return "duplicate" and change nothing.
    - A new event_id for an observation_id that was already counted (the
      producer published the same observation twice): record the event_id
      with outcome "already_counted", leave the tally alone, and return
      "already_counted".
    - Otherwise record the event_id with outcome "applied", record the
      observation_id, add 1 to the station's tally, and return "applied".
    - Any other database error (for example a CHECK constraint failing on a
      malformed event) is not a duplicate: let it propagate, with nothing kept.
    - Two deliveries of the same event at the same moment must still count once.
    """
    pass
