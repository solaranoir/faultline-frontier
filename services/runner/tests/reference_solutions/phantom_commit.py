"""Reference solution for challenge-phantom-commit."""

import hashlib
import json
import uuid


class KeyReused(Exception):
    """The idempotency key was already used for a different request."""


def fingerprint(payload: dict) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


class OrderService:
    def __init__(self, connect):
        self.connect = connect

    def create_order(self, idempotency_key: str, payload: dict) -> dict:
        fp = fingerprint(payload)
        db = self.connect()
        try:
            db.execute("BEGIN IMMEDIATE")  # take the write lock before checking the key
            try:
                row = db.execute(
                    "SELECT fingerprint, order_id FROM idempotency WHERE key = ?",
                    (idempotency_key,),
                ).fetchone()
                if row is not None:
                    db.execute("ROLLBACK")
                    if row[0] != fp:
                        raise KeyReused(idempotency_key)
                    return {"order_id": row[1], "status": "replayed"}
                order_id = uuid.uuid4().hex
                db.execute(
                    "INSERT INTO orders VALUES (?, ?, ?, ?)",
                    (order_id, payload["customer"], payload["item"], payload["quantity"]),
                )
                db.execute(
                    "INSERT INTO idempotency VALUES (?, ?, ?)",
                    (idempotency_key, fp, order_id),
                )
                db.execute(
                    "INSERT INTO outbox (order_id, type) VALUES (?, 'order_created')",
                    (order_id,),
                )
                db.execute("COMMIT")
            except BaseException:
                if db.in_transaction:
                    db.execute("ROLLBACK")
                raise
            return {"order_id": order_id, "status": "created"}
        finally:
            db.close()

    def find_by_key(self, idempotency_key: str) -> dict | None:
        db = self.connect()
        try:
            row = db.execute(
                "SELECT o.order_id, o.customer, o.item, o.quantity FROM idempotency i "
                "JOIN orders o ON o.order_id = i.order_id WHERE i.key = ?",
                (idempotency_key,),
            ).fetchone()
        finally:
            db.close()
        if row is None:
            return None
        return dict(zip(("order_id", "customer", "item", "quantity"), row, strict=True))
