import sqlite3

# Schema (created by the tests):
#   orders(order_id TEXT PRIMARY KEY, customer TEXT NOT NULL, item TEXT NOT NULL,
#          quantity INTEGER NOT NULL)
#   idempotency(key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, order_id TEXT NOT NULL)
#   outbox(event_id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL,
#          type TEXT NOT NULL)
#
# Connections are in autocommit mode: use BEGIN (or BEGIN IMMEDIATE), COMMIT and
# ROLLBACK yourself. Database errors propagate.


class KeyReused(Exception):
    """The idempotency key was already used for a different request."""


class OrderService:
    def __init__(self, connect):
        self.connect = connect  # call it to get a new sqlite3.Connection

    def create_order(self, idempotency_key: str, payload: dict) -> dict:
        """Create the order described by payload ({"customer", "item", "quantity"}).

        - First request for this key: insert the order, remember the key with a
          fingerprint of the payload, and add one outbox row ("order_created"),
          all in one transaction. Return {"order_id": ..., "status": "created"}.
        - Same key, same payload (key order in the dict does not matter): change
          nothing and return {"order_id": <the original>, "status": "replayed"}.
        - Same key, different payload: raise KeyReused and change nothing.
        - If anything fails before the commit, nothing is stored, so a retry can
          create the order.
        """
        pass

    def find_by_key(self, idempotency_key: str) -> dict | None:
        """Return {"order_id", "customer", "item", "quantity"} for the order
        created with this key, or None."""
        pass
