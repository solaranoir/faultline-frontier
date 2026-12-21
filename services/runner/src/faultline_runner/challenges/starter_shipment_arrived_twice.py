import sqlite3


def handle_shipment(conn: sqlite3.Connection, event: dict) -> bool:
    """Apply a shipment event at most once, however often it is delivered.

    event looks like {"event_id": "S-118", "outpost": "sage", "crates": 5}.

    Tables:
      stock(outpost TEXT PRIMARY KEY, crates INTEGER NOT NULL, ...)
      processed_events(event_id TEXT PRIMARY KEY)

    - A new event: add its crates to the outpost's stock, record its
      event_id in processed_events, commit both together, return True.
    - An event_id already recorded: change nothing and return False.
    - An outpost with no stock row: raise KeyError(outpost), record nothing.
    - If anything fails, neither the stock change nor the event_id may
      be committed, and the exception reaches the caller.

    The same event can be delivered to two workers at once, each with its
    own connection. Use conn.execute().
    """
    pass
