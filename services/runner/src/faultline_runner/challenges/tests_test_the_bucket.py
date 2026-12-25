"""Grading tests for challenge-test-the-bucket. Runs inside the sandbox.

The learner's CHECKS are run against correct buckets and against defective ones.
Test function names are test_<testId>; the harness reports them by testId.
"""

from typing import ClassVar

from solution import CHECKS, FakeClock


class Correct:
    def __init__(self, capacity, refill_per_second, clock):
        self.capacity, self.rate, self.clock = capacity, refill_per_second, clock
        self.tokens, self.last = float(capacity), clock()

    def _refill(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + max(0.0, now - self.last) * self.rate)
        self.last = max(self.last, now)

    def allow(self):
        self._refill()
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class OtherCorrect:
    """Same contract, different internals: checks that peek at attributes fail here."""

    __slots__ = ("_cap", "_level", "_per_second", "_seen", "_time")

    def __init__(self, capacity, refill_per_second, clock):
        self._cap, self._per_second, self._time = capacity, refill_per_second, clock
        self._seen = clock()
        self._level = float(capacity)

    def allow(self):
        now = self._time()
        if now > self._seen:
            self._level = min(self._cap, self._level + (now - self._seen) * self._per_second)
            self._seen = now
        if self._level < 1:
            return False
        self._level -= 1
        return True


class OffByOneCapacity(Correct):
    def __init__(self, capacity, refill_per_second, clock):
        super().__init__(capacity, refill_per_second, clock)
        self.tokens = float(capacity - 1)


class StrictBoundary(Correct):
    def allow(self):
        self._refill()
        if self.tokens > 1:
            self.tokens -= 1
            return True
        return False


class WrongRate(Correct):
    def _refill(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + max(0.0, now - self.last))
        self.last = max(self.last, now)


class WholeSeconds(Correct):
    def _refill(self):
        now = self.clock()
        elapsed = int(max(0.0, now - self.last))
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = max(self.last, now)


class Uncapped(Correct):
    def _refill(self):
        now = self.clock()
        self.tokens = self.tokens + max(0.0, now - self.last) * self.rate
        self.last = max(self.last, now)


class RefillsAgain(Correct):
    def _refill(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + max(0.0, now - self.last) * self.rate)


class BackwardAdds(Correct):
    def _refill(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + abs(now - self.last) * self.rate)
        self.last = max(self.last, now)


class ForgetsLatest(Correct):
    def _refill(self):
        now = self.clock()
        self.tokens = min(self.capacity, self.tokens + max(0.0, now - self.last) * self.rate)
        self.last = now


class RejectionCosts(Correct):
    def allow(self):
        self._refill()
        self.tokens -= 1
        return self.tokens >= 0


class SharedTokens(Correct):
    pool: ClassVar[list[float]] = []

    def __init__(self, capacity, refill_per_second, clock):
        super().__init__(capacity, refill_per_second, clock)
        if not SharedTokens.pool:
            SharedTokens.pool.append(float(capacity))

    @property
    def tokens(self):
        return SharedTokens.pool[0]

    @tokens.setter
    def tokens(self, value):
        if SharedTokens.pool:
            SharedTokens.pool[0] = value


def failures(bucket_class):
    """Names of the learner's checks that fail on bucket_class, each on a fresh clock."""
    failed = []
    for check in CHECKS:
        clock = FakeClock()
        SharedTokens.pool.clear()

        def make(capacity=10, rate=2, _clock=clock):
            return bucket_class(capacity, rate, _clock)

        try:
            check(make, clock)
        except Exception:  # an assertion, NotImplementedError or any error
            failed.append(getattr(check, "__name__", repr(check)))
    return failed


def assert_trusted():
    assert CHECKS, "CHECKS is empty: an empty suite proves nothing"
    assert failures(Correct) == [], "every check must pass on the correct bucket"
    assert failures(OtherCorrect) == [], "checks must use only allow() and the clock"


def assert_caught(defective):
    assert_trusted()
    assert failures(defective), f"no check notices {defective.__name__}"


def test_tb_correct_passes():
    assert_trusted()


def test_tb_capacity():
    assert_caught(OffByOneCapacity)


def test_tb_exact_boundary():
    assert_caught(StrictBoundary)


def test_tb_refill_rate():
    assert_caught(WrongRate)


def test_tb_fractional_refill():
    assert_caught(WholeSeconds)


def test_tb_capacity_cap():
    assert_caught(Uncapped)


def test_tb_zero_elapsed():
    assert_caught(RefillsAgain)


def test_tb_backward_clock():
    assert_caught(BackwardAdds)


def test_tb_clock_recovery():
    assert_caught(ForgetsLatest)


def test_tb_repeated_rejection():
    assert_caught(RejectionCosts)


def test_tb_independent_instances():
    assert_caught(SharedTokens)
