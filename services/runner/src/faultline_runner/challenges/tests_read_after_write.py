"""Grading tests for challenge-read-after-write. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Replication lag is controlled with catch_up(), not with real waiting. Every
test writes a value the store has never held, so no assertion can pass just
because the expected value was already there.
"""

import asyncio
import time

import pytest
from solution import ReplicatedDatabase, Session, eventually


def seeded():
    """A database whose replica already holds an older profile."""
    db = ReplicatedDatabase()
    db.write("profile:7", "Wyatt Earp")
    db.catch_up()
    return db


def test_raw_write_returns_versions():
    db = seeded()
    session = Session(db)
    assert session.write("profile:7", "Doc Holliday") == 2
    assert session.write("profile:7", "Calamity Jane") == 3
    assert session.write("profile:9", "Annie Oakley") == 1
    assert db.primary.data["profile:7"] == ("Calamity Jane", 3)


def test_raw_reads_own_write_immediately():
    db = seeded()
    session = Session(db)
    session.write("profile:7", "Doc Holliday")
    # The replica still lags; read-your-writes must hold anyway, with no polling.
    assert db.replica.data["profile:7"] == ("Wyatt Earp", 1)
    assert session.read("profile:7") == "Doc Holliday"


def test_raw_other_sessions_stay_on_replica():
    db = seeded()
    writer, reader = Session(db), Session(db)
    writer.write("profile:7", "Doc Holliday")
    primary_reads = db.primary.reads
    # Another session was never promised this write: it may see the old value.
    assert reader.read("profile:7") == "Wyatt Earp"
    # A key the writer never wrote doesn't need the primary either.
    assert writer.read("profile:9") is None
    assert db.primary.reads == primary_reads, "only reads that need the primary may use it"


def test_raw_caught_up_reads_use_replica():
    db = seeded()
    session = Session(db)
    session.write("profile:7", "Doc Holliday")
    db.catch_up()
    primary_reads = db.primary.reads
    assert session.read("profile:7") == "Doc Holliday"
    assert db.primary.reads == primary_reads, "once the replica has the write, read the replica"
    # A newer write sends reads back to the primary until the replica catches up again.
    session.write("profile:7", "Calamity Jane")
    assert session.read("profile:7") == "Calamity Jane"
    assert db.primary.reads == primary_reads + 1


def test_raw_eventually_returns_when_visible():
    db = seeded()
    Session(db).write("profile:7", "Doc Holliday")
    checks = 0

    async def visible():
        nonlocal checks
        checks += 1
        if checks == 3:
            db.catch_up()  # replication lands while the test is polling
        return db.replica.data["profile:7"][0] == "Doc Holliday"

    started = time.monotonic()
    asyncio.run(eventually(visible, timeout=2.0, interval=0.01))
    assert checks == 3, "stop polling as soon as the value is visible"
    assert time.monotonic() - started < 1.0, "don't wait out the full timeout"


def test_raw_eventually_times_out():
    checks = 0

    async def never():
        nonlocal checks
        checks += 1
        return False

    started = time.monotonic()
    with pytest.raises(TimeoutError):
        asyncio.run(eventually(never, timeout=0.1, interval=0.01))
    elapsed = time.monotonic() - started
    assert elapsed < 1.0, "the timeout bounds the polling"
    assert checks >= 2, "poll repeatedly, not once"

    async def ready():
        return True

    for bad in ({"timeout": 0}, {"interval": 0}, {"timeout": -1.0}):
        with pytest.raises(ValueError):
            asyncio.run(eventually(ready, **bad))
