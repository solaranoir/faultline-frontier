import sqlite3


class NotFound(Exception):
    """The observation does not exist (an API answers 404)."""

    def __init__(self, observation_id: int):
        super().__init__(f"observation {observation_id} does not exist")
        self.observation_id = observation_id


class VersionConflict(Exception):
    """The observation exists but is no longer at the expected version (409)."""

    def __init__(self, observation_id: int, expected: int, current: int):
        super().__init__(
            f"observation {observation_id} is at version {current}, not {expected}"
        )
        self.observation_id = observation_id
        self.expected = expected
        self.current = current


def correct_signal(
    conn: sqlite3.Connection, observation_id: int, signal_db: float, expected_version: int
) -> int:
    """Store a corrected signal_db only if the row is still at expected_version.

    Table: observations(id INTEGER PRIMARY KEY, signal_db REAL, version INTEGER).

    - Success: set signal_db, add 1 to version, commit, return the new version.
    - The row exists at another version: raise VersionConflict with its
      current version, and change nothing.
    - No such row: raise NotFound.
    - A database error (for example "database is locked") is not a conflict:
      let it propagate.
    - Never leave a transaction open when the function returns or raises.
    """
    pass
