"""Grading tests for challenge-half-open-stampede. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio

import pytest
from solution import AsyncCircuitBreaker, CircuitOpenError, State


class FakeClock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


class Dependency:
    """Counts calls. Fails while `failing` is set; can hold callers on a gate."""

    def __init__(self, failing: bool = False) -> None:
        self.failing = failing
        self.calls = 0
        self.gate: asyncio.Event | None = None

    async def __call__(self) -> str:
        self.calls += 1
        if self.gate is not None:
            await self.gate.wait()
        if self.failing:
            raise ConnectionError("dependency unavailable")
        return "ok"


async def trip(breaker: AsyncCircuitBreaker, dependency: Dependency, times: int) -> None:
    dependency.failing = True
    for _ in range(times):
        with pytest.raises(ConnectionError):
            await breaker.call(dependency)


def test_half_open_opens_after_threshold():
    async def scenario():
        breaker = AsyncCircuitBreaker(clock=FakeClock())
        dependency = Dependency()
        await trip(breaker, dependency, 2)
        assert breaker.state == State.CLOSED, "two failures must not open a threshold-3 breaker"
        await trip(breaker, dependency, 1)
        assert breaker.state == State.OPEN, "the third consecutive failure opens the breaker"

    asyncio.run(scenario())


def test_half_open_success_resets_count():
    async def scenario():
        breaker = AsyncCircuitBreaker(clock=FakeClock())
        dependency = Dependency()
        await trip(breaker, dependency, 2)
        dependency.failing = False
        assert await breaker.call(dependency) == "ok"
        await trip(breaker, dependency, 2)
        assert breaker.state == State.CLOSED, "failures must be consecutive"

    asyncio.run(scenario())


def test_half_open_rejects_while_open():
    async def scenario():
        clock = FakeClock()
        breaker = AsyncCircuitBreaker(clock=clock)
        dependency = Dependency()
        await trip(breaker, dependency, 3)
        calls = dependency.calls
        clock.now += 9.9
        with pytest.raises(CircuitOpenError):
            await breaker.call(dependency)
        assert dependency.calls == calls, "an open breaker must not call the dependency"

    asyncio.run(scenario())


def test_half_open_probe_success_closes():
    async def scenario():
        clock = FakeClock()
        breaker = AsyncCircuitBreaker(clock=clock)
        dependency = Dependency()
        await trip(breaker, dependency, 3)
        clock.now += 10
        dependency.failing = False
        assert await breaker.call(dependency) == "ok", "after the timeout one probe is admitted"
        assert breaker.state == State.CLOSED
        assert await breaker.call(dependency) == "ok"

    asyncio.run(scenario())


def test_half_open_probe_failure_reopens():
    async def scenario():
        clock = FakeClock()
        breaker = AsyncCircuitBreaker(clock=clock)
        dependency = Dependency()
        await trip(breaker, dependency, 3)
        clock.now += 10
        with pytest.raises(ConnectionError):
            await breaker.call(dependency)  # the probe fails
        assert breaker.state == State.OPEN, "a failed probe reopens the breaker"

        calls = dependency.calls
        clock.now += 9.9
        with pytest.raises(CircuitOpenError):
            await breaker.call(dependency)
        assert dependency.calls == calls, "the timeout restarts when the probe fails"

    asyncio.run(scenario())


def test_half_open_single_probe_under_concurrency():
    async def scenario():
        clock = FakeClock()
        breaker = AsyncCircuitBreaker(clock=clock)
        dependency = Dependency()
        await trip(breaker, dependency, 3)
        clock.now += 10
        dependency.failing = False
        dependency.calls = 0
        dependency.gate = asyncio.Event()  # hold the probe in flight

        callers = [asyncio.create_task(breaker.call(dependency)) for _ in range(20)]
        for _ in range(5):
            await asyncio.sleep(0)
        dependency.gate.set()
        results = await asyncio.gather(*callers, return_exceptions=True)

        assert dependency.calls == 1, f"{dependency.calls} probes reached the dependency"
        assert results.count("ok") == 1
        rejected = [r for r in results if isinstance(r, CircuitOpenError)]
        assert len(rejected) == 19, "every other caller must be rejected, not queued"
        assert breaker.state == State.CLOSED

    asyncio.run(scenario())


def test_half_open_stampede_after_failed_probe():
    async def scenario():
        clock = FakeClock()
        breaker = AsyncCircuitBreaker(failure_threshold=5, recovery_timeout=30, clock=clock)
        dependency = Dependency()
        await trip(breaker, dependency, 4)
        assert breaker.state == State.CLOSED, "failure_threshold must be honored"
        await trip(breaker, dependency, 1)
        assert breaker.state == State.OPEN

        for expected_state in (State.OPEN, State.CLOSED):  # a failed stampede, then a good one
            clock.now += 30
            dependency.failing = expected_state == State.OPEN
            dependency.calls = 0
            dependency.gate = asyncio.Event()
            callers = [asyncio.create_task(breaker.call(dependency)) for _ in range(20)]
            for _ in range(5):
                await asyncio.sleep(0)
            dependency.gate.set()
            results = await asyncio.gather(*callers, return_exceptions=True)

            assert dependency.calls == 1, "exactly one probe per recovery window"
            assert sum(isinstance(r, CircuitOpenError) for r in results) == 19
            assert breaker.state == expected_state

    asyncio.run(scenario())
