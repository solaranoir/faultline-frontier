import sqlite3


class NotFound(Exception):
    """The observation does not exist (an API answers 404)."""

    def __init__(self, observation_id: int):
        super().__init__(f"observation {observation_id} does not exist")
        self.observation_id = observation_id


class VersionConflict(Exception):
    """The observation exists but is no longer at the expected version (409)."""

    def __init__(self, observation_id: int, expected: int, current: int):
        super().__init__(f"observation {observation_id} is at version {current}, not {expected}")
        self.observation_id = observation_id
        self.expected = expected
        self.current = current


def correct_signal(
    conn: sqlite3.Connection, observation_id: int, signal_db: float, expected_version: int
) -> int:
    with conn:  # commits on success, rolls back on any exception
        cursor = conn.execute(
            "UPDATE observations SET signal_db = ?, version = version + 1 "
            "WHERE id = ? AND version = ?",
            (signal_db, observation_id, expected_version),
        )
    if cursor.rowcount == 1:
        return expected_version + 1
    # Zero rows: classify only now, after the write was refused.
    row = conn.execute(
        "SELECT version FROM observations WHERE id = ?", (observation_id,)
    ).fetchone()
    if row is None:
        raise NotFound(observation_id)
    raise VersionConflict(observation_id, expected_version, row[0])
