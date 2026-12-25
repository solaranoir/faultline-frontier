"""Test the Assumptions: the token-bucket boundary testing lab.

TokenBucket and FakeClock are given; don't change them. Your job is CHECKS: a list of
check functions that together pin down the bucket's contract, so that a bucket that
breaks any part of it fails at least one check.

The contract (capacity 10 and refill 2 per second in the examples):
- A new bucket holds capacity tokens. allow() takes one token and returns True, or
  returns False and takes nothing when less than one token is left.
- Tokens accrue continuously at refill_per_second, fractions included, and never
  above capacity. Exactly one token is enough.
- No time passing adds nothing, however often allow() is called.
- A clock that goes backwards adds nothing, and when it comes forward again only time
  beyond the latest reading counts.
- Buckets are independent.

Each check is called as check(make, clock): make(capacity=10, rate=2) returns a new
bucket on that FakeClock, and clock.advance(seconds) moves time. Use only allow() and
the clock: the grader also runs your checks on a correct bucket with different
internals, and on ten defective ones. A check fails by raising (assert is fine).

The grade: every check must pass on the correct buckets, and each defective bucket
must fail at least one check. A check that still raises NotImplementedError fails on
the correct bucket, so a half-finished list can't pass.
"""


class TokenBucket:
    """Starts with capacity tokens; refill_per_second accrue continuously, capped at capacity."""

    def __init__(self, capacity, refill_per_second, clock):
        self.capacity = capacity
        self.rate = refill_per_second
        self.clock = clock
        self.tokens = float(capacity)
        self.last = clock()

    def _refill(self):
        now = self.clock()
        elapsed = max(0.0, now - self.last)  # a clock that goes backwards adds nothing
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = max(self.last, now)

    def allow(self):
        self._refill()
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class FakeClock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


def check_capacity(make, clock):
    """A new bucket accepts exactly capacity immediate requests."""
    bucket = make()
    assert [bucket.allow() for _ in range(10)] == [True] * 10
    small = make(capacity=3)
    assert [small.allow() for _ in range(4)] == [True, True, True, False]


def check_exhaustion(make, clock):
    """The request after the last token is rejected."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    assert bucket.allow() is False


def check_exact_boundary(make, clock):
    """Exactly one accrued token is enough for one request."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(0.5)  # exactly one token at 2 per second
    assert bucket.allow() is True
    assert bucket.allow() is False


def check_refill_rate(make, clock):
    """One second refills refill_per_second tokens."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(1)
    assert [bucket.allow() for _ in range(3)] == [True, True, False]
    fast = make(rate=5)
    for _ in range(10):
        fast.allow()
    clock.advance(1)
    assert sum(fast.allow() for _ in range(6)) == 5


def check_fractional_refill(make, clock):
    """Fractions of a token accumulate across steps."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(0.25)
    assert bucket.allow() is False  # half a token
    clock.advance(0.25)
    assert bucket.allow() is True  # the halves add up


def check_capacity_cap(make, clock):
    """A long wait refills to capacity and no further."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(100)
    assert sum(bucket.allow() for _ in range(20)) == 10


def check_zero_elapsed(make, clock):
    """Repeated calls with no time passing add nothing."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(1)
    assert [bucket.allow() for _ in range(5)] == [True, True, False, False, False]


def check_backward_clock(make, clock):
    """A clock that goes backwards creates no tokens."""
    clock.advance(10)
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(-5)
    assert bucket.allow() is False


def check_recovery_after_regression(make, clock):
    """After a regression, only time beyond the latest reading counts."""
    clock.advance(10)
    bucket = make()
    for _ in range(10):
        bucket.allow()
    clock.advance(-5)
    bucket.allow()
    clock.advance(5)  # back to the latest reading: no time has really passed
    assert bucket.allow() is False
    clock.advance(0.5)
    assert bucket.allow() is True


def check_repeated_rejection(make, clock):
    """Rejected requests take nothing."""
    bucket = make()
    for _ in range(10):
        bucket.allow()
    for _ in range(5):
        assert bucket.allow() is False
    clock.advance(0.5)
    assert bucket.allow() is True  # the rejections cost nothing


def check_independent_instances(make, clock):
    """Two buckets don't share tokens."""
    first, second = make(), make()
    for _ in range(10):
        first.allow()
    assert first.allow() is False
    assert [second.allow() for _ in range(10)] == [True] * 10


CHECKS = [
    check_capacity,
    check_exhaustion,
    check_exact_boundary,
    check_refill_rate,
    check_fractional_refill,
    check_capacity_cap,
    check_zero_elapsed,
    check_backward_clock,
    check_recovery_after_regression,
    check_repeated_rejection,
    check_independent_instances,
]
