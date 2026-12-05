import sqlite3


class InventoryService:
    def __init__(self, connect):
        self.connect = connect

    def reserve(self, sku: str, order_id: str, idempotency_key: str) -> bool:
        db = self.connect()
        try:
            with db:  # one transaction: both writes commit, or neither does
                taken = db.execute(
                    "UPDATE inventory SET quantity = quantity - 1 WHERE sku = ? AND quantity > 0",
                    (sku,),
                ).rowcount
                if taken == 0:
                    raise LookupError("out of stock")
                db.execute(
                    "INSERT INTO reservations (idempotency_key, order_id, sku, status) "
                    "VALUES (?, ?, ?, 'reserved')",
                    (idempotency_key, order_id, sku),
                )
            return True
        except sqlite3.IntegrityError:
            # The key (or order) already has a reservation; our decrement rolled back.
            return self._already_reserved(db, idempotency_key)
        except LookupError:
            return self._already_reserved(db, idempotency_key)
        finally:
            db.close()

    @staticmethod
    def _already_reserved(db: sqlite3.Connection, idempotency_key: str) -> bool:
        row = db.execute(
            "SELECT 1 FROM reservations WHERE idempotency_key = ?", (idempotency_key,)
        ).fetchone()
        return row is not None

    def release(self, order_id: str) -> bool:
        db = self.connect()
        try:
            with db:
                row = db.execute(
                    "UPDATE reservations SET status = 'released' "
                    "WHERE order_id = ? AND status = 'reserved' RETURNING sku",
                    (order_id,),
                ).fetchone()
                if row is None:
                    return False
                db.execute("UPDATE inventory SET quantity = quantity + 1 WHERE sku = ?", (row[0],))
            return True
        finally:
            db.close()
