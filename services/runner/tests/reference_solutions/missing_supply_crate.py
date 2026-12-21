import sqlite3


def purchase(conn: sqlite3.Connection, item: str, qty: int = 1) -> bool:
    if not isinstance(qty, int) or isinstance(qty, bool) or qty <= 0:
        raise ValueError(f"qty must be a positive int, got {qty!r}")
    with conn:
        cursor = conn.execute(
            "UPDATE inventory SET stock = stock - ? WHERE item = ? AND stock >= ?",
            (qty, item, qty),
        )
        if cursor.rowcount == 1:
            return True
        known = conn.execute("SELECT 1 FROM inventory WHERE item = ?", (item,)).fetchone()
    if known is None:
        raise KeyError(item)
    return False
