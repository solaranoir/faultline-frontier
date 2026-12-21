"""Grading tests for challenge-recovery-coordinator. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Sleep is injected, fakes are scripted, and events (never real waits) decide
when checks finish. Every run is bounded so a hang fails instead of blocking.
"""

import asyncio

import pytest
from solution import check_all, check_with_retry

LIMIT = 1.0


class Scripted:
    """A HealthChecker double that replays outcomes; the last one repeats."""

    def __init__(self, *outcomes):
        self.outcomes, self.calls = list(outcomes), 0

    async def check_health(self):
        self.calls += 1
        outcome = self.outcomes.pop(0) if len(self.outcomes) > 1 else self.outcomes[0]
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


class Gated:
    """A HealthChecker double that waits on an event and records cancellation."""

    def __init__(self, started, all_started, release, name, expected):
        self.started, self.all_started, self.release = started, all_started, release
        self.name, self.expected = name, expected
        self.cancelled, self.calls = False, 0

    async def check_health(self):
        self.calls += 1
        if self.cancelled:  # asked again after being cancelled: fail fast, don't hang
            raise asyncio.CancelledError()
        self.started.add(self.name)
        if self.started >= self.expected:
            self.all_started.set()
        try:
            await self.release.wait()
            return True
        except asyncio.CancelledError:
            self.cancelled = True
            raise


def bounded(coro):
    async def run():
        async with asyncio.timeout(LIMIT):
            return await coro()

    return asyncio.run(run())


def recorder():
    delays = []

    async def fake_sleep(seconds):
        delays.append(seconds)

    return delays, fake_sleep


def test_coordinator_retry_one_service():
    delays, sleep = recorder()
    service = Scripted(ConnectionError(), TimeoutError(), True)
    assert bounded(lambda: check_with_retry(service, sleep=sleep)) is True
    assert service.calls == 3
    assert delays == pytest.approx([0.1, 0.2])

    delays, sleep = recorder()
    down = Scripted(TimeoutError())
    assert bounded(lambda: check_with_retry(down, max_attempts=4, sleep=sleep)) is False
    assert down.calls == 4 and len(delays) == 3

    unhealthy = Scripted(False)
    assert bounded(lambda: check_with_retry(unhealthy, sleep=sleep)) is False
    assert unhealthy.calls == 1


def test_coordinator_full_report():
    delays, sleep = recorder()
    services = {
        "api": Scripted(True),
        "database": Scripted(ConnectionError(), ConnectionError(), True),
        "broker": Scripted(TimeoutError()),
        "cache": Scripted(False),
    }
    report = bounded(lambda: check_all(services, sleep=sleep))
    assert report == {"api": True, "database": True, "broker": False, "cache": False}
    assert [s.calls for s in services.values()] == [1, 3, 3, 1]
    assert sorted(delays) == pytest.approx([0.1, 0.1, 0.2, 0.2])


def test_coordinator_checks_concurrently():
    async def scenario():
        started, all_started, release = set(), asyncio.Event(), asyncio.Event()
        names = {"api", "database", "broker"}
        services = {n: Gated(started, all_started, release, n, names) for n in names}
        round_ = asyncio.create_task(check_all(services))
        await all_started.wait()  # a sequential coordinator never gets here
        release.set()
        return await round_

    assert bounded(scenario) == {"api": True, "database": True, "broker": True}


def test_coordinator_bug_cancels_siblings_mid_backoff():
    async def scenario():
        in_backoff = asyncio.Event()
        cancelled_in_backoff = []

        async def sleep(seconds):
            in_backoff.set()
            try:
                await asyncio.Event().wait()  # a backoff that never ends
            except asyncio.CancelledError:
                cancelled_in_backoff.append(seconds)
                raise

        class Buggy:
            async def check_health(self):
                await in_backoff.wait()  # fail while the broker is backing off
                raise KeyError("replica")

        broker = Scripted(ConnectionError(), True)
        with pytest.raises(ExceptionGroup) as caught:
            await check_all({"broker": broker, "database": Buggy()}, sleep=sleep)
        return caught.value, broker, cancelled_in_backoff

    group, broker, cancelled = bounded(scenario)
    assert group.subgroup(KeyError) is not None
    assert cancelled == [pytest.approx(0.1)], "the broker's backoff must be cancelled"
    assert broker.calls == 1, "no retry after cancellation"


def test_coordinator_cancellation_propagates():
    async def scenario():
        started, all_started, release = set(), asyncio.Event(), asyncio.Event()
        names = {"api", "database"}
        gated = {n: Gated(started, all_started, release, n, names) for n in names}
        round_ = asyncio.create_task(check_all(gated))
        await all_started.wait()
        round_.cancel()
        with pytest.raises(asyncio.CancelledError):
            await round_
        return gated

    gated = bounded(scenario)
    assert all(service.cancelled for service in gated.values())
    assert [service.calls for service in gated.values()] == [1, 1], (
        "a cancelled check must not be retried"
    )
