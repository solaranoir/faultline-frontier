"""Grading tests for challenge-fault-injection. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Every fault is scripted on a fake dependency, so each run fails the same way.
Each experiment checks the baseline, the behaviour during the fault, and the
recovery afterwards.
"""

import asyncio
import time

import pytest
from solution import HANG, FakeCache, FakeDatabase, ProfileReader

WYATT = {"id": 7, "name": "Wyatt Earp", "town": "Tombstone"}


def setup():
    cache = FakeCache()
    db = FakeDatabase({7: WYATT})
    return cache, db, ProfileReader(cache, db, cache_timeout=0.05)


def test_fi_baseline_read_through():
    async def scenario():
        cache, db, reader = setup()
        first = await reader.get(7)
        second = await reader.get(7)
        return cache, db, reader, first, second

    cache, db, reader, first, second = asyncio.run(scenario())
    assert first == WYATT and second == WYATT
    assert db.reads == 1, "the second read must be a cache hit"
    assert cache.data["profile:7"] == WYATT
    assert reader.degraded == 0


def test_fi_cache_outage_degrades():
    async def scenario():
        cache, db, reader = setup()
        cache.faults.outage(ConnectionError("redis refused"))
        results = [await reader.get(7), await reader.get(7)]
        return db, reader, results

    db, reader, results = asyncio.run(scenario())
    assert results == [WYATT, WYATT], "a cache outage must not fail the request"
    assert db.reads == 2, "with the cache down, every read goes to the database"
    assert reader.degraded >= 2, "count each degraded read"


def test_fi_hanging_cache_is_bounded():
    async def scenario():
        cache, _db, reader = setup()
        cache.faults.script(HANG, HANG)
        started = time.monotonic()
        try:
            # A guard for the test itself, far above the 0.05 s cache timeout.
            profile = await asyncio.wait_for(reader.get(7), 2.0)
        except TimeoutError:
            pytest.fail("the hanging cache call was never given up on: wrap it in cache_timeout")
        return reader, profile, time.monotonic() - started

    reader, profile, elapsed = asyncio.run(scenario())
    assert profile == WYATT
    assert elapsed < 1.0, "a hanging cache must cost at most the cache timeout"
    assert reader.degraded >= 1


def test_fi_cache_write_failure_ignored():
    async def scenario():
        cache, _db, reader = setup()
        # The read misses normally; only the write that follows fails.
        cache.faults.script(None, ConnectionError("redis went away"))
        profile = await reader.get(7)
        return cache, reader, profile

    cache, reader, profile = asyncio.run(scenario())
    assert profile == WYATT
    assert "profile:7" not in cache.data
    assert reader.degraded == 1


def test_fi_recovers_after_outage():
    async def scenario():
        cache, db, reader = setup()
        cache.faults.outage(ConnectionError("redis refused"))
        await reader.get(7)
        cache.faults.heal()
        refill = await reader.get(7)  # repopulates the cache
        reads_after_refill = db.reads
        hit = await reader.get(7)
        return db, refill, hit, reads_after_refill

    db, refill, hit, reads_after_refill = asyncio.run(scenario())
    assert refill == WYATT and hit == WYATT
    assert db.reads == reads_after_refill, "after recovery, reads are cache hits again"


def test_fi_real_errors_propagate():
    async def run(fault_target, error):
        cache, db, reader = setup()
        (cache if fault_target == "cache" else db).faults.script(error)
        return await reader.get(7)

    with pytest.raises(ConnectionError):
        asyncio.run(run("db", ConnectionError("postgres down")))
    with pytest.raises(TypeError):
        asyncio.run(run("cache", TypeError("bug in the cache client")))
    with pytest.raises(KeyError):

        async def unknown():
            _cache, _db, reader = setup()
            return await reader.get(99)

        asyncio.run(unknown())

    async def cancelled():
        cache, db, reader = setup()
        cache.faults.script(HANG)
        reader.cache_timeout = 5.0
        task = asyncio.create_task(reader.get(7))
        await asyncio.sleep(0.01)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        return db

    db = asyncio.run(cancelled())
    assert db.reads == 0, "a cancelled request is not a cache failure to degrade from"
