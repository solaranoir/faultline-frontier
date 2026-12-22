import sqlite3


class InvalidAmount(ValueError):
    """The amount is not a positive whole number of dollars."""


class UnknownAccount(LookupError):
    """No account has this id."""


class InsufficientFunds(Exception):
    """The account exists but its balance does not cover the amount."""


def withdraw(conn: sqlite3.Connection, account_id: int, amount: int) -> int:
    """Pay out amount from the account and return the new balance.

    Tables:
      accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL)
      payouts(id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, amount INTEGER NOT NULL)

    - amount must be an int greater than 0 (not a bool, float or string):
      otherwise raise InvalidAmount before touching the database.
    - In one transaction, lower the balance and record a payouts row, but only
      if the balance covers the amount. Two withdrawals must never both spend
      the same dollars, however their statements interleave.
    - No such account: raise UnknownAccount. Not enough money: raise
      InsufficientFunds. Either way, change nothing.
    - A database error must leave both tables as they were: let it propagate.
    - Never leave a transaction open when the function returns or raises.
    """
    pass


def payout_summary(conn: sqlite3.Connection) -> tuple[int, int]:
    """Return (number of payouts, total amount paid) from one consistent view.

    Another connection may record a payout while this runs. The two numbers
    must describe the same set of rows. Leave no transaction open.
    """
    pass
