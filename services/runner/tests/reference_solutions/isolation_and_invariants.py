import sqlite3


class InvalidAmount(ValueError):
    """The amount is not a positive whole number of dollars."""


class UnknownAccount(LookupError):
    """No account has this id."""


class InsufficientFunds(Exception):
    """The account exists but its balance does not cover the amount."""


def withdraw(conn: sqlite3.Connection, account_id: int, amount: int) -> int:
    if isinstance(amount, bool) or not isinstance(amount, int) or amount <= 0:
        raise InvalidAmount(f"amount must be a positive int, got {amount!r}")
    with conn:  # balance and payout commit together, or neither does
        cursor = conn.execute(
            "UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?",
            (amount, account_id, amount),
        )
        if cursor.rowcount == 1:
            conn.execute(
                "INSERT INTO payouts (account_id, amount) VALUES (?, ?)", (account_id, amount)
            )
            return conn.execute(
                "SELECT balance FROM accounts WHERE id = ?", (account_id,)
            ).fetchone()[0]
    row = conn.execute("SELECT 1 FROM accounts WHERE id = ?", (account_id,)).fetchone()
    if row is None:
        raise UnknownAccount(account_id)
    raise InsufficientFunds(account_id)


def payout_summary(conn: sqlite3.Connection) -> tuple[int, int]:
    count, total = conn.execute("SELECT count(*), coalesce(sum(amount), 0) FROM payouts").fetchone()
    return count, total
