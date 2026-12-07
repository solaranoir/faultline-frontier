"""Grading tests for challenge-to-thread. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import threading
import time

import pytest
from solution import TrailGateway


class Tracker:
    """A blocking lookup that records how many copies run at once."""

    def __init__(self, seconds: float = 0.0, gate: threading.Event | None = None) -> None:
        self.seconds, self.gate = seconds, gate
        self.lock = threading.Lock()
        self.active = self.peak = 0
        self.started: list[str] = []

    def __call__(self, key: str) -> str:
        with self.lock:
            self.active += 1
            self.peak = max(self.peak, self.active)
            self.started.append(key)
        try:
            if self.gate is not None:
                self.gate.wait(1.0)  # a blocked loop still finishes, and fails plainly
            else:
                time.sleep(self.seconds)  # blocking, like a legacy driver
            return f"record {key}"
        finally:
            with self.lock:
                self.active -= 1


async def until(condition, seconds: float = 3.0) -> None:
    deadline = time.monotonic() + seconds
    while not condition():
        assert time.monotonic() < deadline, "timed out waiting for the lookups to start"
        await asyncio.sleep(0.005)


def test_to_thread_returns_result():
    async def scenario():
        return await TrailGateway(Tracker(), max_threads=2).fetch("plot 7")

    assert asyncio.run(scenario()) == "record plot 7", "fetch should return what lookup returned"


def test_to_thread_loop_stays_responsive():
    ticks = 0

    async def heartbeat():
        nonlocal ticks
        while True:
            ticks += 1
            await asyncio.sleep(0.01)

    async def scenario():
        beat = asyncio.create_task(heartbeat())
        await asyncio.sleep(0)
        start = ticks
        result = await TrailGateway(Tracker(seconds=0.3), max_threads=1).fetch("ledger")
        beat.cancel()
        return result, ticks - start

    result, during = asyncio.run(scenario())
    assert result == "record ledger"
    assert during >= 8, (
        f"the event loop ran only {during} heartbeat ticks during a 0.3 s lookup: "
        "the blocking call is holding the loop. Run it in a worker thread."
    )


def test_to_thread_errors_propagate():
    def broken(key: str) -> str:
        raise KeyError(key)

    async def scenario():
        return await TrailGateway(broken, max_threads=1).fetch("missing")

    with pytest.raises(KeyError, match="missing"):
        asyncio.run(scenario())


def test_to_thread_runs_in_parallel_within_limit():
    tracker = Tracker(seconds=0.1)

    async def scenario():
        gateway = TrailGateway(tracker, max_threads=3)
        return await asyncio.gather(*(gateway.fetch(f"plot {i}") for i in range(9)))

    results = asyncio.run(scenario())
    assert results == [f"record plot {i}" for i in range(9)], "results came back out of order"
    assert tracker.peak <= 3, f"{tracker.peak} lookups ran at once; the limit is 3"
    assert tracker.peak == 3, (
        f"at most {tracker.peak} lookup(s) ran at once: with a limit of 3, nine "
        "lookups should run three at a time"
    )


def test_to_thread_cancel_keeps_the_bound():
    gate = threading.Event()
    tracker = Tracker(gate=gate)

    async def scenario():
        gateway = TrailGateway(tracker, max_threads=2)
        first = [asyncio.create_task(gateway.fetch(f"first {i}")) for i in range(2)]
        await until(lambda: len(tracker.started) == 2)
        for task in first:
            task.cancel()
        outcomes = await asyncio.gather(*first, return_exceptions=True)
        second = [asyncio.create_task(gateway.fetch(f"second {i}")) for i in range(2)]
        await asyncio.sleep(0.15)
        started_early = sorted(tracker.started)
        gate.set()
        results = await asyncio.wait_for(asyncio.gather(*second), 5)
        return outcomes, started_early, results

    outcomes, started_early, results = asyncio.run(scenario())
    assert all(isinstance(o, asyncio.CancelledError) for o in outcomes), (
        "a cancelled caller should get CancelledError"
    )
    assert started_early == ["first 0", "first 1"], (
        "new lookups started while two cancelled ones were still running in their "
        f"threads: {tracker.peak} ran at once with a limit of 2. Cancelling the caller "
        "doesn't stop the thread, so its slot is only free when the thread finishes."
    )
    assert results == ["record second 0", "record second 1"]
    assert tracker.peak <= 2
