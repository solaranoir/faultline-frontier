"""Database connections for the Land Office. Read-only: supplied by the expedition.

Each test gets a fresh SQLite file. Every connection enforces foreign keys and
waits up to ten seconds for a lock rather than failing at once: in a rush,
filers queue for the write lock.
"""

import os
import sqlite3

from . import faults

DEFAULT_PATH = "/tmp/work/land_office.db"  # inside the sandbox: a fresh tmpfs per run


class Connection(sqlite3.Connection):
    """A normal sqlite3 connection that reports each statement to app.faults,
    so the tests can replay a rush in the same order every time."""

    def execute(self, sql, parameters=(), /):
        faults.statement(sql)
        return super().execute(sql, parameters)

    def executemany(self, sql, parameters, /):
        faults.statement(sql)
        return super().executemany(sql, parameters)

    def executescript(self, sql_script, /):
        faults.statement(sql_script)
        return super().executescript(sql_script)


def connect(path: str | None = None) -> Connection:
    """A new connection. Use one per thread or task; never share one."""
    conn = sqlite3.connect(
        path or os.environ.get("LAND_OFFICE_DB", DEFAULT_PATH),
        timeout=10.0,
        isolation_level=None,  # autocommit: you begin and end transactions yourself
        check_same_thread=True,
        factory=Connection,
    )
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    return conn
