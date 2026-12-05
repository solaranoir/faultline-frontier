"""Grading tests for challenge-vanishing-checkpoint. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import sqlite3
import tempfile
from pathlib import Path

import pytest
from solution import CheckpointProcessor

SCHEMA = """
CREATE TABLE balances (account TEXT PRIMARY KEY, amount INTEGER NOT NULL);
CREATE TABLE applied (event_id TEXT PRIMARY KEY);
CREATE TABLE quarantine (offset INTEGER PRIMARY KEY, event_id TEXT, reason TEXT NOT NULL);
CREATE TABLE progress (id INTEGER PRIMARY KEY CHECK (id = 1), last_offset INTEGER NOT NULL);
INSERT INTO progress VALUES (1, 0);
"""

POINTS = ("before_commit", "after_effect", "after_checkpoint")


class Crash(Exception):
    """The worker process dies here."""


def events(invalid_eight: bool = False) -> list[dict]:
    batch = [
        {
            "offset": n,
            "event_id": f"e{n}",
            "account": "radio" if n % 2 else "relay",
            "amount": n * 10,
        }
        for n in range(1, 11)
    ]
    if invalid_eight:
        batch[7] = {"offset": 8, "event_id": "e8", "account": "relay", "amount": "lots"}
    return batch


def expected(batch: list[dict]) -> dict[str, int]:
    totals: dict[str, int] = {}
    seen = set()
    for e in batch:
        amount = e["amount"]
        if isinstance(amount, int) and amount > 0 and e["event_id"] not in seen:
            seen.add(e["event_id"])
            totals[e["account"]] = totals.get(e["account"], 0) + amount
    return totals


class Worker:
    """Opens connections for one worker process; crash() closes them all,
    which rolls back anything uncommitted, like a killed process."""

    def __init__(self, path: Path, crash_at: tuple[str, int] | None = None):
        self.path = path
        self.crash_at = crash_at
        self.connections: list[sqlite3.Connection] = []
        self.seen: list[tuple[str, int]] = []

    def connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path, isolation_level=None, timeout=1)
        self.connections.append(db)
        return db

    def crash(self, point: str, offset: int) -> None:
        assert point in POINTS, f"unknown crash point {point!r}"
        self.seen.append((point, offset))
        if (point, offset) == self.crash_at:
            raise Crash(f"{point} at offset {offset}")

    def run(self, batch: list[dict]) -> None:
        processor = CheckpointProcessor(self.connect, self.crash)
        try:
            processor.run(batch)
        finally:
            for db in self.connections:
                db.close()


def make_db() -> Path:
    path = Path(tempfile.mkdtemp()) / "events.db"
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    db.close()
    return path


def state(path: Path) -> tuple[dict[str, int], int, list[int]]:
    db = sqlite3.connect(path)
    try:
        balances = dict(db.execute("SELECT account, amount FROM balances"))
        (last,) = db.execute("SELECT last_offset FROM progress").fetchone()
        rows = db.execute("SELECT offset FROM quarantine ORDER BY offset")
        quarantined = [row[0] for row in rows]
    finally:
        db.close()
    return balances, last, quarantined


def crash_then_restart(batch: list[dict], crash_at: tuple[str, int]) -> tuple[Path, tuple]:
    path = make_db()
    with pytest.raises(Crash):
        Worker(path, crash_at).run(batch)
    after_crash = state(path)
    Worker(path).run(batch)
    return path, after_crash


def test_vanishing_checkpoint_normal_run():
    path = make_db()
    batch = events()
    worker = Worker(path)
    worker.run(batch)
    assert state(path) == (expected(batch), 10, []), "all 10 events applied once"
    for point in POINTS:
        assert [o for p, o in worker.seen if p == point] == list(range(1, 11)), (
            f"call crash({point!r}, offset) once per event, in order"
        )
    Worker(path).run(batch)
    assert state(path) == (expected(batch), 10, []), "redelivering the batch changes nothing"


def test_vanishing_checkpoint_crash_after_event_6():
    batch = events()
    path, after_crash = crash_then_restart(batch, ("after_checkpoint", 6))
    totals = expected(batch[:6])
    assert after_crash == (totals, 6, []), "events 1-6 and checkpoint 6 are durable"
    assert state(path) == (expected(batch), 10, []), "the restart finishes events 7-10"


def test_vanishing_checkpoint_crash_before_checkpoint():
    batch = events()
    path, after_crash = crash_then_restart(batch, ("after_effect", 6))
    assert after_crash[0] == expected(batch[:6]), "event 6's effect was committed before the crash"
    assert after_crash[1] in (5, 6), "the checkpoint never passes durable work"
    assert state(path) == (expected(batch), 10, []), "replaying event 6 must not apply it twice"


def test_vanishing_checkpoint_crash_before_commit():
    batch = events()
    path, after_crash = crash_then_restart(batch, ("before_commit", 6))
    assert after_crash == (expected(batch[:5]), 5, []), (
        "nothing from event 6 is durable, and the checkpoint stays at 5"
    )
    assert state(path) == (expected(batch), 10, []), "the restart applies event 6 exactly once"


def test_vanishing_checkpoint_invalid_event_quarantined():
    batch = events(invalid_eight=True)
    path = make_db()
    Worker(path).run(batch)
    assert state(path) == (expected(batch), 10, [8]), "event 8 is quarantined; 9 and 10 still run"
    db = sqlite3.connect(path)
    (reason,) = db.execute("SELECT reason FROM quarantine WHERE offset = 8").fetchone()
    db.close()
    assert reason, "record why event 8 was quarantined"

    for point in ("after_effect", "after_checkpoint"):
        path, _ = crash_then_restart(batch, (point, 8))
        assert state(path) == (expected(batch), 10, [8]), f"crash at {point} on 8, then restart"


def test_vanishing_checkpoint_every_crash_point():
    # Event e3 is redelivered at offset 11, as after a producer retry.
    batch = events(invalid_eight=True)
    batch.append({"offset": 11, "event_id": "e3", "account": "radio", "amount": 30})
    want = (expected(batch), 11, [8])
    path = make_db()
    Worker(path).run(batch)
    assert state(path) == want, "a redelivered event_id is applied once, even at a new offset"
    for offset in range(1, 12):
        for point in POINTS:
            path, (_, last, _) = crash_then_restart(batch, (point, offset))
            assert last <= offset, f"crash at {point} on {offset}: checkpoint ran ahead to {last}"
            assert state(path) == want, f"crash at {point} on offset {offset}, then restart"
