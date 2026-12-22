import sqlite3
import uuid
from collections.abc import Mapping
from typing import Any


def handle_patch(
    conn: sqlite3.Connection,
    observation_id: str,
    body: Any,
    headers: Mapping[str, str],
    log: list[dict[str, Any]],
) -> tuple[int, dict[str, Any]]:
    """PATCH /observations/{observation_id}: correct one observation's signal_db.

    Table: observations(id INTEGER PRIMARY KEY, signal_db REAL, version INTEGER).

    Request id: the X-Request-ID header (any letter case) if present and not
    empty, otherwise a new uuid4 hex. Every response body has "request_id".

    Validation (422, nothing written):
    - observation_id must be the digits of an integer of at least 1.
    - body must be a dict with signal_db, a number from -200 to 50, and
      expected_version, an int of at least 1. A bool is neither. Ignore
      other fields.
    - Respond {"error": "validation", "fields": [every bad field, sorted], "request_id": ...}.

    Write with one conditional UPDATE that also adds 1 to version, then:
    - 200 {"id": int, "signal_db": float, "version": new version, "request_id": ...},
      and log {"event": "observation.corrected", "request_id", "observation_id", "version"}.
    - Row at another version: 409 {"error": "version_conflict", "current_version": ..., "request_id": ...},
      and log {"event": "observation.conflict", "request_id", "observation_id",
      "expected_version", "current_version"}.
    - No such row: 404 {"error": "not_found", "request_id": ...}.
    - sqlite3.OperationalError (for example "database is locked"): 503
      {"error": "unavailable", "request_id": ...}, with no database message in
      the body, and log {"event": "observation.failed", "request_id",
      "observation_id", "error": the exception's class name}.
    Never leave a transaction open.
    """
    pass
