"""Grading tests for challenge-last-dispatch. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Slow services wait on Events, never on long sleeps; the only real waits are
deadlines and timeouts of 50 to 100 ms.
"""

import asyncio
import time

import pytest
from solution import fetch_all, request_id

SETTLE = 50


async def settle():
    for _ in range(SETTLE):
        await asyncio.sleep(0)


class Service:
    """A fake dependency: returns, raises or hangs, and records what it saw."""

    def __init__(self, result=None, error=None, hang=False):
        self.result, self.error, self.hang = result, error, hang
        self.calls = 0
        self.seen_request = None
        self.cancelled = False
        self.entered = asyncio.Event()
        self.release = asyncio.Event()

    async def __call__(self):
        self.calls += 1
        self.seen_request = request_id.get()
        self.entered.set()
        try:
            if self.hang:
                await asyncio.Event().wait()
            if self.error is not None:
                raise self.error
            return self.result
        except asyncio.CancelledError:
            self.cancelled = True
            raise


class Held(Service):
    async def __call__(self):
        self.calls += 1
        self.entered.set()
        await self.release.wait()
        return self.result


def test_dispatch_all_succeed():
    async def scenario():
        services = {name: Service(result=name.upper()) for name in ("weather", "rail", "stage")}
        token = request_id.set("caller")
        try:
            report = await fetch_all(services, request="REQ-7", deadline=1.0)
            after = request_id.get()
        finally:
            request_id.reset(token)
        return services, report, after

    services, report, after = asyncio.run(scenario())
    assert report.results == {"weather": "WEATHER", "rail": "RAIL", "stage": "STAGE"}
    assert report.timed_out == [] and report.failed == []
    assert all(s.seen_request == "REQ-7" for s in services.values()), (
        "every call sees the request id"
    )
    assert after == "caller", "the caller's own request id must be restored"
    for bad in ({"limit": 0}, {"deadline": 0}):
        with pytest.raises(ValueError):
            asyncio.run(fetch_all({}, request="x", **{"deadline": 1.0, **bad}))


def test_dispatch_respects_limit():
    async def scenario():
        services = {f"s{i}": Held(result=i) for i in range(5)}
        task = asyncio.create_task(
            fetch_all(services, request="R", deadline=5.0, limit=2, default_timeout=5.0)
        )
        ops = list(services.values())
        await asyncio.wait_for(ops[0].entered.wait(), 1.0)
        await asyncio.wait_for(ops[1].entered.wait(), 1.0)
        await settle()
        assert [op.calls for op in ops] == [1, 1, 0, 0, 0], "at most two services at once"
        ops[0].release.set()
        await asyncio.wait_for(ops[2].entered.wait(), 1.0)
        await settle()
        assert [op.calls for op in ops] == [1, 1, 1, 0, 0]
        for op in ops:
            op.release.set()
        return await task

    report = asyncio.run(scenario())
    assert report.results == {f"s{i}": i for i in range(5)}


def test_dispatch_per_dependency_timeouts():
    async def scenario():
        services = {
            "weather": Service("sun"),
            "stage": Service(hang=True),
            "rail": Service("on time"),
        }
        started = time.monotonic()
        report = await fetch_all(
            services,
            request="R",
            deadline=2.0,
            limit=3,
            timeouts={"stage": 0.05},
            default_timeout=2.0,
        )
        return services, report, time.monotonic() - started

    services, report, elapsed = asyncio.run(scenario())
    assert report.results == {"weather": "sun", "rail": "on time"}, "partial results are returned"
    assert report.timed_out == ["stage"]
    assert services["stage"].cancelled, "the timed-out call must be cancelled"
    assert elapsed < 1.0, "stage's own 50 ms timeout applies, not the 2 s default"


def test_dispatch_shared_deadline_covers_queueing():
    async def scenario():
        services = {"slow": Service(hang=True), "next": Service("a"), "last": Service("b")}
        started = time.monotonic()
        report = await fetch_all(services, request="R", deadline=0.1, limit=1, default_timeout=5.0)
        return services, report, time.monotonic() - started

    services, report, elapsed = asyncio.run(scenario())
    assert report.timed_out == ["slow", "next", "last"]
    assert services["next"].calls == 0 and services["last"].calls == 0, (
        "a service whose turn comes after the deadline must not be called"
    )
    assert elapsed < 1.0, "the whole fetch stops at its deadline"


def test_dispatch_connection_errors_are_failures():
    services = {"weather": Service("sun"), "rail": Service(error=ConnectionError("refused"))}
    report = asyncio.run(fetch_all(services, request="R", deadline=1.0))
    assert report.results == {"weather": "sun"}
    assert report.failed == ["rail"] and report.timed_out == []


def test_dispatch_bug_cancels_siblings():
    async def scenario():
        services = {"stuck": Service(hang=True), "buggy": Service(error=ValueError("bad payload"))}
        with pytest.raises(BaseException) as caught:
            await fetch_all(services, request="R", deadline=5.0, limit=2, default_timeout=5.0)
        # Read the flag now: asyncio.run() would cancel leftovers on shutdown anyway.
        return caught.value, services["stuck"].cancelled

    error, stuck_cancelled = asyncio.run(scenario())
    bugs = error.exceptions if isinstance(error, BaseExceptionGroup) else (error,)
    assert any(isinstance(e, ValueError) for e in bugs), "a bug must reach the caller"
    assert stuck_cancelled, "a bug cancels the other calls before fetch_all returns"


def test_dispatch_caller_cancellation():
    async def scenario():
        services = {"a": Service(hang=True), "b": Service(hang=True)}
        token = request_id.set("caller")
        task = asyncio.create_task(
            fetch_all(services, request="R", deadline=5.0, default_timeout=5.0)
        )
        await asyncio.wait_for(services["a"].entered.wait(), 1.0)
        await asyncio.wait_for(services["b"].entered.wait(), 1.0)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        after = request_id.get()
        request_id.reset(token)
        return [s.cancelled for s in services.values()], after

    cancelled, after = asyncio.run(scenario())
    assert cancelled == [True, True], "the caller's cancellation reaches every call"
    assert after == "caller"
