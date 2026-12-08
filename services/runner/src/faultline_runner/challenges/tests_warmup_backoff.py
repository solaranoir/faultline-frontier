"""Grading tests for challenge-warmup-backoff. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

import pytest
from solution import backoff_delay, call_with_retry


class Flaky:
    """Fails with the given errors in order, then returns "ok"."""

    def __init__(self, *errors: BaseException):
        self.errors = list(errors)
        self.calls = 0

    def __call__(self) -> str:
        self.calls += 1
        if self.errors:
            raise self.errors.pop(0)
        return "ok"


def test_warmup_backoff_delay_grows_and_caps():
    top = lambda: 1.0  # noqa: E731
    delays = [backoff_delay(n, 0.1, 1.0, top) for n in range(6)]
    assert delays == pytest.approx([0.1, 0.2, 0.4, 0.8, 1.0, 1.0])


def test_warmup_backoff_full_jitter():
    assert backoff_delay(3, 0.1, 1.0, lambda: 0.5) == pytest.approx(0.4)
    assert backoff_delay(3, 0.1, 1.0, lambda: 0.0) == 0.0
    assert backoff_delay(10, 0.1, 1.0, lambda: 0.25) == pytest.approx(0.25)


def test_warmup_backoff_recovers_from_transient_errors():
    operation = Flaky(ConnectionError("503"), TimeoutError("slow"))
    sleeps: list[float] = []
    result = call_with_retry(
        operation, max_attempts=3, base=0.1, cap=1.0, sleep=sleeps.append, rand=lambda: 1.0
    )
    assert result == "ok"
    assert operation.calls == 3
    assert sleeps == pytest.approx([0.1, 0.2])


def test_warmup_backoff_gives_up():
    operation = Flaky(*(ConnectionError(f"503 #{n}") for n in range(10)))
    sleeps: list[float] = []
    with pytest.raises(ConnectionError, match="503 #3"):
        call_with_retry(
            operation, max_attempts=4, base=0.1, cap=1.0, sleep=sleeps.append, rand=lambda: 1.0
        )
    assert operation.calls == 4
    assert len(sleeps) == 3, "no sleep after the final attempt"


def test_warmup_backoff_no_retry_for_bugs():
    operation = Flaky(ValueError("bad request"))
    sleeps: list[float] = []
    with pytest.raises(ValueError):
        call_with_retry(
            operation, max_attempts=5, base=0.1, cap=1.0, sleep=sleeps.append, rand=lambda: 1.0
        )
    assert operation.calls == 1
    assert sleeps == []


def test_warmup_backoff_randomized_bounds():
    rng = random.Random(136)  # noqa: S311 (seeded test data, not security)
    for _ in range(500):
        base = rng.uniform(0.001, 2.0)
        cap = rng.uniform(base, 60.0)
        attempt = rng.choice([rng.randrange(0, 12), rng.randrange(12, 5000)])
        draw = rng.random()
        delay = backoff_delay(attempt, base, cap, lambda draw=draw: draw)
        ceiling = min(cap, base * 2 ** min(attempt, 64))
        assert 0.0 <= delay <= cap
        assert delay == pytest.approx(draw * ceiling), (attempt, base, cap, draw)
