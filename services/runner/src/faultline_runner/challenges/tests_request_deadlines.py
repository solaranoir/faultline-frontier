"""Grading tests for challenge-request-deadlines. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Deadline arithmetic uses a fake clock. The few real waits are 50 ms.
"""

import asyncio
import time

import pytest
from solution import Deadline, call_within, retry_within


class FakeClock:
    def __init__(self, now=100.0):
        self.now = now

    def __call__(self):
        return self.now


class Stuck:
    """An operation that never finishes on its own, and records its cancellation."""

    def __init__(self):
        self.calls = 0
        self.cancelled = False

    async def __call__(self):
        self.calls += 1
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            self.cancelled = True
            raise


def test_deadline_remaining_shrinks():
    clock = FakeClock(100.0)
    deadline = Deadline(2.0, clock=clock)
    assert deadline.remaining() == pytest.approx(2.0)
    clock.now = 100.9
    assert deadline.remaining() == pytest.approx(1.1)
    clock.now = 101.85
    assert deadline.remaining() == pytest.approx(0.15)
    assert not deadline.expired()


def test_deadline_expires_and_never_goes_negative():
    clock = FakeClock(10.0)
    deadline = Deadline(1.0, clock=clock)
    clock.now = 11.0
    assert deadline.remaining() == 0
    assert deadline.expired()
    clock.now = 15.0
    assert deadline.remaining() == 0, "remaining() must never be negative"
    assert deadline.expired()
    for bad in (0, -1.0):
        with pytest.raises(ValueError):
            Deadline(bad, clock=clock)


def test_call_within_uses_smaller_limit():
    async def scenario(budget, timeout):
        stuck = Stuck()
        started = time.monotonic()
        with pytest.raises(TimeoutError):
            await call_within(Deadline(budget), stuck, timeout=timeout)
        return stuck, time.monotonic() - started

    # The deadline is the smaller limit: the call gets only what is left.
    stuck, elapsed = asyncio.run(scenario(0.05, 2.0))
    assert elapsed < 1.0, "the call must stop at the deadline, not after its own timeout"
    assert stuck.cancelled, "the stuck operation must be cancelled, not left running"
    # The per-call timeout is the smaller limit.
    stuck, elapsed = asyncio.run(scenario(2.0, 0.05))
    assert elapsed < 1.0
    assert stuck.cancelled

    async def quick():
        return "ok"

    assert asyncio.run(call_within(Deadline(5.0), quick, timeout=1.0)) == "ok"


def test_call_within_expired_does_not_start():
    clock = FakeClock(0.0)
    deadline = Deadline(1.0, clock=clock)
    clock.now = 2.0
    stuck = Stuck()
    with pytest.raises(TimeoutError):
        asyncio.run(call_within(deadline, stuck, timeout=1.0))
    assert stuck.calls == 0, "an expired deadline must not start the call"


def test_retry_within_stops_at_deadline():
    clock = FakeClock(0.0)
    deadline = Deadline(1.0, clock=clock)
    calls = 0

    async def flaky():
        nonlocal calls
        calls += 1
        clock.now += 0.4  # each failed attempt uses 400 ms of the budget
        raise ConnectionError("refused")

    with pytest.raises(TimeoutError):
        asyncio.run(retry_within(deadline, flaky, attempts=10, timeout=1.0))
    assert calls == 3, f"attempts start at 0, 400 and 800 ms; none after 1,000 ms (got {calls})"


def test_retry_within_retries_only_transient():
    async def run(*outcomes, attempts=3):
        script = list(outcomes)
        calls = 0

        async def operation():
            nonlocal calls
            calls += 1
            outcome = script.pop(0) if len(script) > 1 else script[0]
            if isinstance(outcome, BaseException):
                raise outcome
            return outcome

        try:
            result = await retry_within(Deadline(5.0), operation, attempts=attempts, timeout=1.0)
        except Exception as error:
            return error, calls
        return result, calls

    assert asyncio.run(run(ConnectionError("x"), TimeoutError("y"), "ok")) == ("ok", 3)
    error, calls = asyncio.run(run(ValueError("bug")))
    assert isinstance(error, ValueError) and calls == 1, "a bug must not be retried"
    error, calls = asyncio.run(run(ConnectionError("down"), attempts=4))
    assert isinstance(error, ConnectionError) and calls == 4, (
        "exhaustion re-raises the last failure"
    )
    error, calls = asyncio.run(run("ok", attempts=0))
    assert isinstance(error, ValueError) and calls == 0


def test_retry_within_caller_cancellation():
    async def scenario():
        stuck = Stuck()
        task = asyncio.create_task(retry_within(Deadline(5.0), stuck, attempts=3, timeout=5.0))
        for _ in range(1000):  # bounded: a solution that never calls must fail, not hang
            if stuck.calls or task.done():
                break
            await asyncio.sleep(0)
        assert stuck.calls == 1, "retry_within must call the operation"
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        return stuck

    stuck = asyncio.run(scenario())
    assert stuck.calls == 1, "a cancelled caller is not a failure to retry"
    assert stuck.cancelled
