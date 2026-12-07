"""Record storage and the merge rules in ADR 0004 §7, done in SQL so concurrent
devices can't race each other."""

import hashlib
import hmac
import json
from typing import Any
from uuid import UUID

from psycopg import Connection
from psycopg.types.json import Jsonb

from .models import (
    BountyAssignmentRecord,
    BountySeedRecord,
    CompletionRecord,
    Record,
    instant,
)

STATUS_ORDER = {"assigned": 0, "expired": 1, "claimed": 2, "claimed-late": 2}


def hash_secret(secret: str) -> bytes:
    return hashlib.sha256(secret.encode("utf-8")).digest()


def record_key(record: Record) -> str:
    """The record's idempotency key, unique per learner and kind."""
    if isinstance(record, CompletionRecord):
        return f"{record.slug}|{record.body.which}"
    if isinstance(record, BountyAssignmentRecord):
        return record.body.localDate
    if isinstance(record, BountySeedRecord):
        return "seed"
    return f"{record.slug}|{record.body.id}"


def stored_body(record: Record) -> dict[str, Any]:
    body = record.body.model_dump(mode="json", exclude_none=True)
    slug = getattr(record, "slug", None)
    return {"slug": slug, **body} if slug else body


def merge(existing: dict[str, Any], incoming: dict[str, Any], kind: str) -> dict[str, Any]:
    """What to keep when a record arrives that's already stored."""
    if kind == "completion":
        # The earliest timestamp wins.
        return incoming if instant(incoming["at"]) < instant(existing["at"]) else existing
    if kind == "bounty-assignment":
        # The earliest-created row wins; status takes the furthest forward.
        earlier = instant(incoming["assignedAt"]) < instant(existing["assignedAt"])
        keep = incoming if earlier else existing
        other = existing if keep is incoming else incoming
        if STATUS_ORDER[other["status"]] > STATUS_ORDER[keep["status"]]:
            keep = {**keep, "status": other["status"]}
            if "evidenceRef" in other:
                keep["evidenceRef"] = other["evidenceRef"]
        return keep
    # Attempts, lab runs and the seed are immutable: the first write wins.
    return existing


def learner_matches(conn: Connection, learner_id: UUID, secret: str) -> bool | None:
    """True or False for a known learner; None if the ID is unknown."""
    row = conn.execute("SELECT secret_hash FROM learners WHERE id = %s", (learner_id,)).fetchone()
    if row is None:
        return None
    return hmac.compare_digest(bytes(row[0]), hash_secret(secret))


def register(conn: Connection, learner_id: UUID, secret: str) -> bool:
    """Create a learner. False if the ID is taken."""
    cur = conn.execute(
        "INSERT INTO learners (id, secret_hash) VALUES (%s, %s) ON CONFLICT (id) DO NOTHING",
        (learner_id, hash_secret(secret)),
    )
    return cur.rowcount == 1


def push(conn: Connection, learner_id: UUID, records: list[Record]) -> dict[str, int]:
    """Store a batch in one transaction. Returns counts of rows created, changed and unchanged."""
    counts = {"created": 0, "changed": 0, "unchanged": 0}
    with conn.transaction():
        for record in records:
            key, body = record_key(record), stored_body(record)
            row = conn.execute(
                "SELECT body FROM records"
                " WHERE learner_id = %s AND kind = %s AND record_id = %s FOR UPDATE",
                (learner_id, record.kind, key),
            ).fetchone()
            if row is None:
                cur = conn.execute(
                    "INSERT INTO records (learner_id, kind, record_id, body)"
                    " VALUES (%s, %s, %s, %s)"
                    " ON CONFLICT DO NOTHING",
                    (learner_id, record.kind, key, Jsonb(body)),
                )
                counts["created" if cur.rowcount else "unchanged"] += 1
                continue
            merged = merge(row[0], body, record.kind)
            if json.dumps(merged, sort_keys=True) == json.dumps(row[0], sort_keys=True):
                counts["unchanged"] += 1
                continue
            conn.execute(
                "UPDATE records SET body = %s, seq = nextval('record_seq'), updated_at = now()"
                " WHERE learner_id = %s AND kind = %s AND record_id = %s",
                (Jsonb(merged), learner_id, record.kind, key),
            )
            counts["changed"] += 1
    return counts


def changes(
    conn: Connection, learner_id: UUID, since: int, limit: int
) -> tuple[list[dict[str, Any]], int, bool]:
    """Records changed after cursor `since`, oldest first. Returns (records, cursor, more)."""
    rows = conn.execute(
        "SELECT kind, body, seq FROM records"
        " WHERE learner_id = %s AND seq > %s ORDER BY seq LIMIT %s",
        (learner_id, since, limit + 1),
    ).fetchall()
    more = len(rows) > limit
    rows = rows[:limit]
    records = []
    for kind, body, _seq in rows:
        slug = body.pop("slug", None)
        records.append({"kind": kind, **({"slug": slug} if slug else {}), "body": body})
    cursor = rows[-1][2] if rows else since
    return records, cursor, more


def delete_learner(conn: Connection, learner_id: UUID) -> None:
    conn.execute("DELETE FROM learners WHERE id = %s", (learner_id,))
