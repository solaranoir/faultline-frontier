import sqlite3
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True, slots=True)
class Correction:
    """The validated request, as a domain value."""

    observation_id: int
    signal_db: float
    expected_version: int


class NotFound(Exception):
    pass


class VersionConflict(Exception):
    def __init__(self, current: int):
        super().__init__(f"now at version {current}")
        self.current = current


def _number(value: Any) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _request_id(headers: Mapping[str, str]) -> str:
    for key, value in headers.items():
        if key.lower() == "x-request-id" and value:
            return value
    return uuid.uuid4().hex


def _validate(observation_id: str, body: Any) -> Correction | list[str]:
    bad = []
    oid = int(observation_id) if observation_id.isdigit() else 0
    if oid < 1:
        bad.append("observation_id")
    fields = body if isinstance(body, dict) else {}
    signal = fields.get("signal_db")
    if not _number(signal) or not -200 <= signal <= 50:
        bad.append("signal_db")
    version = fields.get("expected_version")
    if not isinstance(version, int) or isinstance(version, bool) or version < 1:
        bad.append("expected_version")
    if bad:
        return sorted(bad)
    return Correction(oid, float(signal), version)


def _write(conn: sqlite3.Connection, change: Correction) -> int:
    with conn:
        cursor = conn.execute(
            "UPDATE observations SET signal_db = ?, version = version + 1 "
            "WHERE id = ? AND version = ?",
            (change.signal_db, change.observation_id, change.expected_version),
        )
    if cursor.rowcount == 1:
        return change.expected_version + 1
    row = conn.execute(
        "SELECT version FROM observations WHERE id = ?", (change.observation_id,)
    ).fetchone()
    if row is None:
        raise NotFound
    raise VersionConflict(row[0])


def handle_patch(
    conn: sqlite3.Connection,
    observation_id: str,
    body: Any,
    headers: Mapping[str, str],
    log: list[dict[str, Any]],
) -> tuple[int, dict[str, Any]]:
    request_id = _request_id(headers)
    change = _validate(observation_id, body)
    if isinstance(change, list):
        return 422, {"error": "validation", "fields": change, "request_id": request_id}
    event = {"request_id": request_id, "observation_id": change.observation_id}
    try:
        version = _write(conn, change)
    except NotFound:
        return 404, {"error": "not_found", "request_id": request_id}
    except VersionConflict as conflict:
        log.append(
            {
                "event": "observation.conflict",
                **event,
                "expected_version": change.expected_version,
                "current_version": conflict.current,
            }
        )
        return 409, {
            "error": "version_conflict",
            "current_version": conflict.current,
            "request_id": request_id,
        }
    except sqlite3.OperationalError as error:
        log.append({"event": "observation.failed", **event, "error": type(error).__name__})
        return 503, {"error": "unavailable", "request_id": request_id}
    log.append({"event": "observation.corrected", **event, "version": version})
    return 200, {
        "id": change.observation_id,
        "signal_db": change.signal_db,
        "version": version,
        "request_id": request_id,
    }
