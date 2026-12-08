"""Database access: the pool and forward-only migrations."""

import logging
from importlib import resources

from psycopg import Connection
from psycopg_pool import ConnectionPool

log = logging.getLogger(__name__)


def migrations() -> list[tuple[int, str]]:
    """(version, SQL) for every file in migrations/, in order."""
    found = []
    for entry in resources.files("faultline_log.migrations").iterdir():
        name = entry.name
        if name.endswith(".sql"):
            found.append((int(name.split("_", 1)[0]), entry.read_text("utf-8")))
    return sorted(found)


def migrate(conn: Connection) -> list[int]:
    """Apply every migration not yet applied, each in its own transaction. Returns those applied."""
    with conn.transaction():
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations ("
            " version int PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
    applied = {row[0] for row in conn.execute("SELECT version FROM schema_migrations").fetchall()}
    done = []
    for version, sql in migrations():
        if version in applied:
            continue
        with conn.transaction():
            # Serialise concurrent start-ups: only one instance applies a migration.
            conn.execute("LOCK TABLE schema_migrations IN EXCLUSIVE MODE")
            if conn.execute(
                "SELECT 1 FROM schema_migrations WHERE version = %s", (version,)
            ).fetchone():
                continue
            conn.execute(sql)  # type: ignore[arg-type]  # trusted, packaged SQL
            conn.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (version,))
        log.info("applied migration %04d", version)
        done.append(version)
    return done


def open_pool(url: str, min_size: int, max_size: int) -> ConnectionPool:
    pool = ConnectionPool(
        url, min_size=min_size, max_size=max_size, open=False, kwargs={"autocommit": True}
    )
    pool.open(wait=True, timeout=30)
    return pool
