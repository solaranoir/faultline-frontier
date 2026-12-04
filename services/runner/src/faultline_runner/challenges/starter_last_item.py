import sqlite3

# Schema (created by the tests):
#   inventory(sku TEXT PRIMARY KEY, quantity INTEGER NOT NULL)
#   reservations(idempotency_key TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE,
#                sku TEXT NOT NULL, status TEXT NOT NULL)  -- 'reserved' or 'released'


class InventoryService:
    def __init__(self, connect):
        self.connect = connect      # call it to get a new sqlite3.Connection

    def reserve(self, sku: str, order_id: str, idempotency_key: str) -> bool:
        """Reserve one unit of sku for order_id.

        Return True if the unit is reserved, including when this idempotency_key
        already reserved it (a retry must not take a second unit).
        Return False if the sku is out of stock. Never let quantity go below 0.
        The stock change and the reservation row must commit together.
        Database errors propagate.
        """
        pass

    def release(self, order_id: str) -> bool:
        """Return the order's unit to stock exactly once (a saga compensation).

        Return True if this call released it; False if it was already
        released or the order is unknown.
        """
        pass
