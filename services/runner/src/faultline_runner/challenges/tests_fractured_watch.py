"""Grading tests for challenge-fractured-watch. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
No test sleeps to guess at timing: fake checks report when they start and
wait on events the test controls, and every run has a one-second bound so a
broken implementation fails instead of hanging.
"""

import asyncio

import pytest
from solution import check_all

LIMIT = 1.0


class Watch:
    """Fake checks: record start, wait for release, record cancellation."""

    def __init__(self, gated):
        self.gated = set(gated)
        self.started, self.finished, self.cancelled = set(), set(), set()
        self.all_started = asyncio.Event()
        self.release = asyncio.Event()

    def check(self, name, outcome=True):
        async def run():
            self.started.add(name)
            if self.gated <= self.started:
                self.all_started.set()
            try:
                await self.release.wait()
                if isinstance(outcome, BaseException):
                    raise outcome
                self.finished.add(name)
                return outcome
            except asyncio.CancelledError:
                self.cancelled.add(name)
                raise

        return run


def run(coro):
    async def bounded():
        async with asyncio.timeout(LIMIT):
            return await coro()

    return asyncio.run(bounded())


def test_watch_all_healthy():
    async def scenario():
        watch = Watch(["api", "db"])
        watch.release.set()
        return await check_all({"api": watch.check("api"), "db": watch.check("db", False)})

    assert run(scenario) == {"api": True, "db": False}


def test_watch_runs_concurrently():
    async def scenario():
        names = ["api", "db", "broker"]
        watch = Watch(names)
        round_ = asyncio.create_task(check_all({n: watch.check(n) for n in names}))
        await watch.all_started.wait()  # a sequential round never gets here
        watch.release.set()
        return await round_

    assert run(scenario) == {"api": True, "db": True, "broker": True}


def test_watch_expected_failure_is_unhealthy():
    async def scenario():
        watch = Watch(["api", "db", "broker"])
        watch.release.set()
        return await check_all(
            {
                "api": watch.check("api"),
                "db": watch.check("db", TimeoutError("slow")),
                "broker": watch.check("broker", ConnectionError("refused")),
            }
        )

    assert run(scenario) == {"api": True, "db": False, "broker": False}


def test_watch_unexpected_error_cancels_siblings():
    async def scenario():
        watch = Watch(["api", "broker"])

        async def buggy():
            await watch.all_started.wait()  # fail only once the others are running
            raise KeyError("replica")

        checks = {"api": watch.check("api"), "db": buggy, "broker": watch.check("broker")}
        with pytest.raises(ExceptionGroup) as caught:
            await check_all(checks)
        return watch, caught.value

    watch, group = run(scenario)
    assert group.subgroup(KeyError) is not None, "the KeyError must reach the caller"
    assert watch.cancelled == {"api", "broker"}, "the other checks must be cancelled"
    assert watch.finished == set()


def test_watch_cancellation_propagates():
    async def scenario():
        names = ["api", "db"]
        watch = Watch(names)
        round_ = asyncio.create_task(check_all({n: watch.check(n) for n in names}))
        await watch.all_started.wait()
        round_.cancel()
        with pytest.raises(asyncio.CancelledError):
            await round_
        return watch

    watch = run(scenario)
    assert watch.cancelled == {"api", "db"}
    assert watch.finished == set()

    async def empty():
        return await check_all({})

    assert run(empty) == {}
