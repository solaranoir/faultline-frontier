import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Correct at the Boundary: The Observation Correction Service (issue 338): the cumulative lab, graded without a web framework. */
export const observationCorrectionsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-observation-corrections",
  "title": "Correct at the Boundary: The Observation Correction Service",
  "description": "Build the PATCH /observations/{observation_id} handler: validate the request, write atomically and conditionally, answer with the right status, and log correlated events.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import sqlite3\nimport uuid\nfrom collections.abc import Mapping\nfrom typing import Any\n\n\ndef handle_patch(\n    conn: sqlite3.Connection,\n    observation_id: str,\n    body: Any,\n    headers: Mapping[str, str],\n    log: list[dict[str, Any]],\n) -> tuple[int, dict[str, Any]]:\n    \"\"\"PATCH /observations/{observation_id}: correct one observation's signal_db.\n\n    Table: observations(id INTEGER PRIMARY KEY, signal_db REAL, version INTEGER).\n\n    Request id: the X-Request-ID header (any letter case) if present and not\n    empty, otherwise a new uuid4 hex. Every response body has \"request_id\".\n\n    Validation (422, nothing written):\n    - observation_id must be the digits of an integer of at least 1.\n    - body must be a dict with signal_db, a number from -200 to 50, and\n      expected_version, an int of at least 1. A bool is neither. Ignore\n      other fields.\n    - Respond {\"error\": \"validation\", \"fields\": [every bad field, sorted], \"request_id\": ...}.\n\n    Write with one conditional UPDATE that also adds 1 to version, then:\n    - 200 {\"id\": int, \"signal_db\": float, \"version\": new version, \"request_id\": ...},\n      and log {\"event\": \"observation.corrected\", \"request_id\", \"observation_id\", \"version\"}.\n    - Row at another version: 409 {\"error\": \"version_conflict\", \"current_version\": ..., \"request_id\": ...},\n      and log {\"event\": \"observation.conflict\", \"request_id\", \"observation_id\",\n      \"expected_version\", \"current_version\"}.\n    - No such row: 404 {\"error\": \"not_found\", \"request_id\": ...}.\n    - sqlite3.OperationalError (for example \"database is locked\"): 503\n      {\"error\": \"unavailable\", \"request_id\": ...}, with no database message in\n      the body, and log {\"event\": \"observation.failed\", \"request_id\",\n      \"observation_id\", \"error\": the exception's class name}.\n    Never leave a transaction open.\n    \"\"\"\n    pass\n",
  "instructions": "The challenge runner has no FastAPI or Pydantic, so the endpoint is a plain function: handle_patch(conn, observation_id, body, headers, log) returns (status, body); a FastAPI route would wrap it. Take the request id from X-Request-ID (any letter case, not empty) or generate a uuid4 hex, and put it in every response body. Validate first and write nothing on failure: observation_id must be the digits of an integer of at least 1. body must be a dict whose signal_db is a number from -200 to 50 and whose expected_version is an int of at least 1; bools are neither, and other fields are ignored. Respond 422 {\"error\": \"validation\", \"fields\": [sorted bad fields], \"request_id\"}. Then write with one conditional UPDATE that adds 1 to version. On success, respond 200 {\"id\", \"signal_db\", \"version\", \"request_id\"} and log an observation.corrected event. A row at another version gets 409 {\"error\": \"version_conflict\", \"current_version\", \"request_id\"} and an observation.conflict event, which also records expected_version and current_version. A missing row gets 404 {\"error\": \"not_found\", \"request_id\"}. sqlite3.OperationalError gets 503 {\"error\": \"unavailable\", \"request_id\"} with no database message, plus an observation.failed event with the exception's class name. Each event is a dict with event, request_id and observation_id. Never leave a transaction open. The instructions in the starter list every field exactly.",
  "expectedFunction": "handle_patch",
  "hints": [
    "Turn the request into a small validated value first, a frozen dataclass for example, and write only from that.",
    "Reuse the Two Clerks pattern: UPDATE ... WHERE id = ? AND version = ?, then a SELECT only when no row changed.",
    "Log the corrected event after the commit, never before: a request that fails must not leave a success event behind.",
    "Correlation ids in logs join a request's log lines. They are not a trace: there are no spans or parents."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "success",
      "name": "A correction succeeds",
      "description": "A valid correction returns 200 with the new version, is committed and logs one corrected event with the request id.",
      "visibility": "public",
      "testId": "lab_success",
      "points": 10
    },
    {
      "id": "versions",
      "name": "Versions increase",
      "description": "Three corrections in turn move the version from 3 to 6.",
      "visibility": "public",
      "testId": "lab_versions_increment",
      "points": 10
    },
    {
      "id": "stale",
      "name": "The stale writer gets 409",
      "description": "A second clerk correcting from version 3 gets 409 with current_version 4, a conflict event, and the first clerk's value stays.",
      "visibility": "public",
      "testId": "lab_stale_writer_conflicts",
      "points": 10
    },
    {
      "id": "missing",
      "name": "Missing is 404",
      "description": "An observation that doesn't exist gets 404 and no corrected event.",
      "visibility": "public",
      "testId": "lab_missing_is_404",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Invalid requests get 422",
      "description": "Out-of-range values, strings, bools, floats for versions, non-objects and bad ids get 422 with every bad field, and nothing is written.",
      "visibility": "public",
      "testId": "lab_validation",
      "points": 15
    },
    {
      "id": "request-ids",
      "name": "Request ids correlate",
      "description": "The header is read in any letter case, and a missing or empty one gets a fresh generated id in the body and the log.",
      "visibility": "public",
      "testId": "lab_request_ids",
      "points": 10
    },
    {
      "id": "concurrent",
      "name": "Six clerks, one winner",
      "description": "Six requests with their own connections correct version 3 at once: one 200, five 409s, and the winner's value is stored.",
      "visibility": "hidden",
      "testId": "lab_concurrent_writers",
      "points": 15
    },
    {
      "id": "atomic",
      "name": "Check and write are one step",
      "description": "Two requests paused after reading still produce one 200 and one 409.",
      "visibility": "hidden",
      "testId": "lab_check_and_write_atomic",
      "points": 10
    },
    {
      "id": "busy",
      "name": "A locked database is 503",
      "description": "While another client holds the write lock, the request gets 503 without the database message, rolls back, and logs a failed event.",
      "visibility": "hidden",
      "testId": "lab_busy_database_is_503",
      "points": 10
    }
  ],
  "optional": true,
  "tags": [
    "optimistic-concurrency",
    "api-design",
    "logging",
    "testing",
    "lab"
  ]
});
