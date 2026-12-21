"""Grading tests for challenge-silent-relay. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Nothing here waits on a real clock: sleep and jitter are injected.
"""

import asyncio

import pytest
from solution import check_with_retry


class Scripted:
    """An async check that raises or returns the scripted outcomes in order."""

    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.calls = 0

    async def __call__(self):
        self.calls += 1
        outcome = self.outcomes.pop(0) if len(self.outcomes) > 1 else self.outcomes[0]
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


def run(check, **settings):
    delays = []

    async def fake_sleep(seconds):
        delays.append(seconds)

    settings.setdefault("jitter", lambda: 1.0)
    result = asyncio.run(check_with_retry(check, sleep=fake_sleep, **settings))
    return result, delays


def test_relay_recovers_after_two_failures():
    check = Scripted(ConnectionError("refused"), TimeoutError("slow"), True)
    result, delays = run(check, max_attempts=3, base_delay=0.1, max_delay=2.0)
    assert result is True
    assert check.calls == 3
    assert delays == pytest.approx([0.1, 0.2])


def test_relay_unhealthy_answer_not_retried():
    check = Scripted(False, True)
    result, delays = run(check, max_attempts=3)
    assert result is False
    assert check.calls == 1, "an unhealthy answer is an answer, not a transient failure"
    assert delays == []


def test_relay_exhaustion_returns_false():
    check = Scripted(ConnectionError("refused"))
    result, delays = run(check, max_attempts=4, base_delay=0.1, max_delay=2.0)
    assert result is False
    assert check.calls == 4
    assert len(delays) == 3, "no sleep after the final attempt"


def test_relay_bug_not_retried():
    check = Scripted(ValueError("bad setting"), True)
    with pytest.raises(ValueError, match="bad setting"):
        run(check, max_attempts=3)
    assert check.calls == 1


def test_relay_invalid_arguments():
    for settings in (
        {"max_attempts": 0},
        {"base_delay": -0.1},
        {"base_delay": 1.0, "max_delay": 0.5},
    ):
        check = Scripted(True)
        with pytest.raises(ValueError):
            run(check, **settings)
        assert check.calls == 0, f"check() must not be called with {settings}"


def test_relay_delays_capped_with_jitter():
    check = Scripted(ConnectionError("refused"))
    result, delays = run(check, max_attempts=8, base_delay=0.1, max_delay=1.0, jitter=lambda: 0.5)
    assert result is False
    assert delays == pytest.approx([0.05, 0.1, 0.2, 0.4, 0.5, 0.5, 0.5])

    # A long outage: the exponent grows huge, the delay stays at the cap.
    check = Scripted(TimeoutError("slow"))
    result, delays = run(
        check, max_attempts=1200, base_delay=0.1, max_delay=1.0, jitter=lambda: 1.0
    )
    assert result is False
    assert check.calls == 1200
    assert len(delays) == 1199 and max(delays) == pytest.approx(1.0)

    # Cancellation is never retried.
    check = Scripted(asyncio.CancelledError(), True)
    with pytest.raises(asyncio.CancelledError):
        run(check, max_attempts=3)
    assert check.calls == 1
