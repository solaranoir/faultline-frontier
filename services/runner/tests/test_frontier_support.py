"""The expedition's deterministic test support (ADR 0005 §8, #179), on the host.

Imports the expedition's own read-only files (trusted code), never learner code.
"""

import asyncio
import sqlite3
import sys
import time
from pathlib import Path

import pytest
from fastapi import FastAPI

LAND = Path(__file__).parents[1] / "src/faultline_runner/expeditions/land_office"
sys.path[:0] = [str(LAND / "tests"), str(LAND / "files")]

import support_frontier as sf  # noqa: E402
from app import db, faults  # noqa: E402

SEEDS = range(1, 26)


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    monkeypatch.setenv("LAND_OFFICE_DB", str(tmp_path / "land.db"))
    conn = db.connect()
    conn.execute("CREATE TABLE claims (plot INTEGER, prospector TEXT)")
    conn.close()


def unique_db(tmp_path):
    conn = db.connect()
    conn.execute("DROP TABLE claims")
    conn.execute("CREATE TABLE claims (plot INTEGER PRIMARY KEY, prospector TEXT NOT NULL)")
    conn.close()


# Seeds and streams -----------------------------------------------------------------


def test_streams_are_seeded_named_and_independent(monkeypatch):
    monkeypatch.setenv("FRONTIER_SEED", "7")
    draws = [sf.stream("plots").random() for _ in range(2)]
    assert draws[0] == draws[1]  # the same seed and name: the same stream
    assert sf.stream("plots").random() == sf.stream("plots", 7).random()
    assert sf.stream("plots", 7).random() != sf.stream("faults", 7).random()
    assert sf.stream("plots", 7).random() != sf.stream("plots", 8).random()


def test_the_seed_comes_from_the_run(monkeypatch):
    monkeypatch.delenv("FRONTIER_SEED", raising=False)
    assert sf.seed() == sf.DEFAULT_SEED
    monkeypatch.setenv("FRONTIER_SEED", "42")
    assert sf.seed() == 42
    monkeypatch.setenv("FRONTIER_SEED", "nope")
    assert sf.seed() == sf.DEFAULT_SEED


def test_failures_name_the_seed_and_scenario(monkeypatch):
    monkeypatch.setenv("FRONTIER_SEED", "42")
    with pytest.raises(AssertionError) as raised, sf.scenario("20 filers rush plot 7"):
        raise AssertionError("Two filings for plot 7 both succeeded")
    assert str(raised.value) == (
        "Two filings for plot 7 both succeeded\n[scenario: 20 filers rush plot 7; seed 42]"
    )


def test_the_fake_clock_moves_only_when_told():
    clock = sf.FakeClock()
    start = clock.time()
    clock.advance(5)
    assert clock.time() == start + 5


# Faults on the wire ------------------------------------------------------------------


def counting_app() -> tuple[FastAPI, list[str]]:
    app = FastAPI()
    calls: list[str] = []

    @app.post("/claims")
    def file() -> dict[str, str]:
        calls.append("file")
        return {"ok": "yes"}

    return app, calls


@pytest.mark.parametrize(
    ("fault", "app_ran", "outcome"),
    [
        (None, True, 200),
        ("drop", False, "ConnectError"),
        ("unavailable", False, 503),
        ("timeout_after", True, "ReadTimeout"),
        ("slow", True, 200),
    ],
)
def test_each_wire_fault(fault, app_ran, outcome):
    app, calls = counting_app()
    clock = sf.FakeClock()
    plan = sf.FaultPlan([fault])

    async def go():
        async with sf.app_client(app, plan, clock) as client:
            try:
                return (await client.post("/claims")).status_code
            except Exception as error:
                return type(error).__name__

    started = time.monotonic()
    assert asyncio.run(go()) == outcome
    assert bool(calls) == app_ran
    assert plan.seen == [("POST /claims", fault)]
    assert clock.time() - 1_000_000.0 == (5.0 if fault == "slow" else 0.0)
    assert time.monotonic() - started < 2  # nothing really sleeps


def test_seeded_plans_repeat_exactly(monkeypatch):
    monkeypatch.setenv("FRONTIER_SEED", "3")
    plan = sf.FaultPlan.seeded(40, rate=0.5)
    assert plan.faults == sf.FaultPlan.seeded(40, rate=0.5).faults
    assert set(plan.faults) - {None} <= set(sf.FAULTS) and None in plan.faults
    monkeypatch.setenv("FRONTIER_SEED", "4")
    assert plan.faults != sf.FaultPlan.seeded(40, rate=0.5).faults


# The rush ----------------------------------------------------------------------------


def check_then_write(i: int) -> str:
    """The Last Item bug: read, then write, with no lock between."""
    conn = db.connect()
    try:
        if conn.execute("SELECT 1 FROM claims WHERE plot = 7").fetchone():
            return "taken"
        conn.execute("INSERT INTO claims VALUES (7, ?)", (f"filer {i}",))
        return "won"
    finally:
        conn.close()


def write_lock_first(i: int) -> str:
    conn = db.connect()
    try:
        conn.execute("BEGIN IMMEDIATE")
        if conn.execute("SELECT 1 FROM claims WHERE plot = 7").fetchone():
            conn.execute("ROLLBACK")
            return "taken"
        conn.execute("INSERT INTO claims VALUES (7, ?)", (f"filer {i}",))
        conn.execute("COMMIT")
        return "won"
    finally:
        conn.close()


def check_then_lock(i: int) -> str:
    """Reads outside the lock, then locks and writes without checking again: still a race."""
    conn = db.connect()
    try:
        if conn.execute("SELECT 1 FROM claims WHERE plot = 7").fetchone():
            return "taken"
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("INSERT INTO claims VALUES (7, ?)", (f"filer {i}",))
        conn.execute("COMMIT")
        return "won"
    finally:
        conn.close()


def owners() -> int:
    conn = db.connect()
    try:
        return conn.execute("SELECT COUNT(*) FROM claims WHERE plot = 7").fetchone()[0]
    finally:
        conn.close()


@pytest.mark.parametrize("run_seed", SEEDS)
def test_the_rush_breaks_check_then_write_every_time(run_seed, monkeypatch, tmp_path):
    monkeypatch.setenv("FRONTIER_SEED", str(run_seed))
    with sf.everyone_reads_first(8):
        results = sf.rush(8, check_then_write)
    assert results.count("won") == 8
    assert owners() == 8


@pytest.mark.parametrize("run_seed", SEEDS)
def test_the_rush_breaks_check_then_write_even_with_a_unique_key(run_seed, monkeypatch, tmp_path):
    """With the database refusing a second owner, the losers get errors, not 409s."""
    monkeypatch.setenv("FRONTIER_SEED", str(run_seed))
    unique_db(tmp_path)
    with sf.everyone_reads_first(8):
        results = sf.rush(8, check_then_write)
    assert results.count("won") == 1
    assert sum(isinstance(r, sqlite3.IntegrityError) for r in results) == 7


@pytest.mark.parametrize("run_seed", SEEDS)
def test_locking_after_the_check_still_loses_every_time(run_seed, monkeypatch):
    """Only a lock taken before the first read exempts a filer from the hold."""
    monkeypatch.setenv("FRONTIER_SEED", str(run_seed))
    with sf.everyone_reads_first(8):
        results = sf.rush(8, check_then_lock)
    assert results.count("won") == 8


@pytest.mark.parametrize("run_seed", SEEDS)
def test_a_write_lock_wins_the_rush_every_time(run_seed, monkeypatch):
    monkeypatch.setenv("FRONTIER_SEED", str(run_seed))
    started = time.monotonic()
    with sf.everyone_reads_first(8):
        results = sf.rush(8, write_lock_first)
    assert results.count("won") == 1 and results.count("taken") == 7
    assert owners() == 1
    assert time.monotonic() - started < 1  # a lock-first filer is never held


def test_the_async_rush_keeps_results_in_filer_order(monkeypatch):
    monkeypatch.setenv("FRONTIER_SEED", "5")

    def task(i):
        async def run():
            await asyncio.sleep(0)
            return i

        return run

    assert asyncio.run(sf.rush_async([task(i) for i in range(6)])) == list(range(6))


def test_statement_hooks_are_removed_afterwards():
    seen: list[str] = []
    with faults.watching_statements(seen.append):
        db.connect().execute("SELECT 1")
    db.connect().execute("SELECT 2")
    assert [s for s in seen if s.startswith("SELECT")] == ["SELECT 1"]
