import sqlite3


def purchase(conn: sqlite3.Connection, item: str, qty: int = 1) -> bool:
    """Take qty of item from the inventory table, if enough is left.

    Table: inventory(item TEXT PRIMARY KEY, stock INTEGER NOT NULL).

    - qty must be a positive int; otherwise raise ValueError and change nothing.
    - If item has no row, raise KeyError(item) and change nothing.
    - If stock >= qty, subtract qty, commit, and return True.
    - Otherwise change nothing and return False.

    Many orders run at once, each with its own connection, so two of them
    must never both succeed from the same stock count. Use conn.execute().
    """
    pass
