"""Database connections for the Land Office. Read-only: supplied by the expedition.

Each test run gets a fresh SQLite file. Every connection enforces foreign keys and
waits up to two seconds for a lock rather than failing at once.
"""

import os
import sqlite3

DEFAULT_PATH = "/tmp/work/land_office.db"  # noqa: S108 (inside the sandbox, a fresh tmpfs per run)


def connect(path: str | None = None) -> sqlite3.Connection:
    """A new connection. Use one per thread or task; never share one."""
    conn = sqlite3.connect(
        path or os.environ.get("LAND_OFFICE_DB", DEFAULT_PATH),
        timeout=2.0,
        isolation_level=None,  # autocommit: you begin and end transactions yourself
        check_same_thread=True,
    )
    conn.execute("PRAGMA foreign_keys = ON")
    conn.row_factory = sqlite3.Row
    return conn
