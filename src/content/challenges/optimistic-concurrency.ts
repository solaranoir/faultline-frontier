import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Two Clerks, One Ledger: Optimistic Concurrency Control (issue 338): an atomic conditional write against real SQLite connections. */
export const optimisticConcurrencyChallenge = CodingChallengeSchema.parse({
  "id": "challenge-optimistic-concurrency",
  "title": "Two Clerks, One Ledger: Write Only If Unchanged",
  "description": "Correct an observation with one conditional UPDATE, tell a stale version from a missing record, and keep a busy database from passing for a conflict.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import sqlite3\n\n\nclass NotFound(Exception):\n    \"\"\"The observation does not exist (an API answers 404).\"\"\"\n\n    def __init__(self, observation_id: int):\n        super().__init__(f\"observation {observation_id} does not exist\")\n        self.observation_id = observation_id\n\n\nclass VersionConflict(Exception):\n    \"\"\"The observation exists but is no longer at the expected version (409).\"\"\"\n\n    def __init__(self, observation_id: int, expected: int, current: int):\n        super().__init__(\n            f\"observation {observation_id} is at version {current}, not {expected}\"\n        )\n        self.observation_id = observation_id\n        self.expected = expected\n        self.current = current\n\n\ndef correct_signal(\n    conn: sqlite3.Connection, observation_id: int, signal_db: float, expected_version: int\n) -> int:\n    \"\"\"Store a corrected signal_db only if the row is still at expected_version.\n\n    Table: observations(id INTEGER PRIMARY KEY, signal_db REAL, version INTEGER).\n\n    - Success: set signal_db, add 1 to version, commit, return the new version.\n    - The row exists at another version: raise VersionConflict with its\n      current version, and change nothing.\n    - No such row: raise NotFound.\n    - A database error (for example \"database is locked\") is not a conflict:\n      let it propagate.\n    - Never leave a transaction open when the function returns or raises.\n    \"\"\"\n    pass\n",
  "instructions": "Implement correct_signal(conn, observation_id, signal_db, expected_version) against the table observations(id INTEGER PRIMARY KEY, signal_db REAL, version INTEGER). In one transaction, set signal_db and add 1 to version only where the id matches and the version is still expected_version; commit and return the new version. If no row was updated, find out why: raise NotFound(observation_id) if the row doesn't exist, or VersionConflict(observation_id, expected_version, current_version) if it does. A stale write must change nothing. A database error such as sqlite3.OperationalError (\"database is locked\") is not a conflict: let it propagate, rolled back. Never leave a transaction open. The tests use real SQLite files and separate connections in separate threads, and they check that the version check and the write can't be separated. Use conn.execute and keep the signature and the two exception classes.",
  "expectedFunction": "correct_signal",
  "hints": [
    "Put the version check in the UPDATE's WHERE clause, not in Python: UPDATE ... WHERE id = ? AND version = ?.",
    "cursor.rowcount tells you whether your write happened. Only when it is 0 do you need a SELECT, to choose between NotFound and VersionConflict.",
    "with conn: commits when the block succeeds and rolls back when it raises, but it doesn't close the connection.",
    "Catch nothing broader than you need: a locked database should reach the caller as sqlite3.OperationalError."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "success",
      "name": "Writes and bumps the version",
      "description": "A correction at the expected version is committed, the version goes up by one, and no transaction is left open.",
      "visibility": "public",
      "testId": "occ_success_increments_version",
      "points": 15
    },
    {
      "id": "stale",
      "name": "A stale writer conflicts",
      "description": "A second correction from version 3 raises VersionConflict with the current version 4 and changes nothing.",
      "visibility": "public",
      "testId": "occ_stale_version_conflicts",
      "points": 15
    },
    {
      "id": "missing",
      "name": "Missing is not stale",
      "description": "Correcting an observation that doesn't exist raises NotFound, not VersionConflict.",
      "visibility": "public",
      "testId": "occ_missing_is_not_found",
      "points": 15
    },
    {
      "id": "concurrent",
      "name": "Eight writers, one winner",
      "description": "Eight threads with their own connections correct the same version at once: exactly one wins, the rest conflict, and the stored value is the winner's.",
      "visibility": "public",
      "testId": "occ_concurrent_writers_one_wins",
      "points": 20
    },
    {
      "id": "atomic",
      "name": "Check and write are one step",
      "description": "Two writers are paused after reading until both have read. A read-then-write in Python lets both win; a conditional UPDATE lets exactly one win.",
      "visibility": "hidden",
      "testId": "occ_check_and_write_are_atomic",
      "points": 20
    },
    {
      "id": "busy",
      "name": "A locked database is not a conflict",
      "description": "While another client holds the write lock, the correction raises sqlite3.OperationalError, rolls back, and changes nothing.",
      "visibility": "hidden",
      "testId": "occ_busy_database_is_not_a_conflict",
      "points": 15
    }
  ],
  "tags": [
    "optimistic-concurrency",
    "sqlite",
    "transactions",
    "testing"
  ]
});
