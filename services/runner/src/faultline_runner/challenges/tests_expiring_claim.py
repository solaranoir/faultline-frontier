"""Grading tests for challenge-expiring-claim. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import threading
import time

from solution import LeaseManager


class FakeClock:
    def __init__(self, now: float = 0.0, delay: float = 0.0):
        self.now = now
        self.delay = delay  # a slow clock read widens any gap between check and claim

    def __call__(self) -> float:
        if self.delay:
            time.sleep(self.delay)
        return self.now


def run_together(count: int, work) -> list:
    barrier = threading.Barrier(count)
    results: list = [None] * count

    def runner(index: int) -> None:
        barrier.wait()
        try:
            results[index] = work(index)
        except Exception as exc:  # report, do not hide
            results[index] = exc

    threads = [threading.Thread(target=runner, args=(i,)) for i in range(count)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return results


def test_expiring_claim_timeline():
    clock = FakeClock()
    leases = LeaseManager(clock)
    assert leases.acquire("forecast", "A", ttl=10) == 1
    clock.now = 9
    assert leases.acquire("forecast", "B", ttl=10) is None, "A's lease is still active at 9 s"
    clock.now = 10
    assert leases.acquire("forecast", "B", ttl=10) == 2
    clock.now = 11
    assert leases.write("forecast", 1, "from A") is False, "A's token is stale"
    assert leases.write("forecast", 2, "from B") is True
    assert leases.read("forecast") == "from B"


def test_expiring_claim_boundary():
    clock = FakeClock(now=100.0)
    leases = LeaseManager(clock)
    assert leases.acquire("forecast", "A", ttl=10) == 1
    clock.now = 109.999
    assert leases.acquire("forecast", "B", ttl=10) is None, "1 ms before expiry"
    assert leases.acquire("forecast", "A", ttl=10) is None, "a holder cannot acquire twice"
    clock.now = 110.0
    assert leases.acquire("forecast", "B", ttl=10) == 2, "the lease expires at exactly expires_at"
    assert leases.read("forecast") is None


def test_expiring_claim_renewal():
    clock = FakeClock()
    leases = LeaseManager(clock)
    token = leases.acquire("forecast", "A", ttl=10)
    clock.now = 8
    assert leases.renew("forecast", "B", token, ttl=10) is False, "only the holder renews"
    assert leases.renew("forecast", "A", token + 1, ttl=10) is False, "wrong token"
    assert leases.renew("forecast", "A", token, ttl=10) is True
    clock.now = 17.5
    assert leases.acquire("forecast", "B", ttl=10) is None, "renewed until 18 s"
    clock.now = 18
    assert leases.renew("forecast", "A", token, ttl=10) is False, "too late: expired at 18 s"
    assert leases.acquire("forecast", "B", ttl=10) == 2


def test_expiring_claim_release():
    clock = FakeClock()
    leases = LeaseManager(clock)
    token_a = leases.acquire("forecast", "A", ttl=30)
    assert leases.release("forecast", "B", token_a) is False, "only the holder releases"
    assert leases.release("forecast", "A", token_a) is True
    assert leases.release("forecast", "A", token_a) is False, "already released"
    token_b = leases.acquire("forecast", "B", ttl=30)
    assert token_b == 2, "a released token is never reissued"
    assert leases.write("forecast", token_a, "late A") is False
    assert leases.write("forecast", token_b, "B") is True


def test_expiring_claim_concurrent_acquire():
    clock = FakeClock(delay=0.001)
    leases = LeaseManager(clock)
    assert leases.acquire("forecast", "A", ttl=10) == 1
    clock.now = 10  # A's lease expires; 20 workers try at exactly that instant
    results = run_together(20, lambda i: leases.acquire("forecast", f"w{i}", ttl=10))

    errors = [r for r in results if isinstance(r, Exception)]
    assert not errors, f"acquire raised: {errors[0]!r}"
    winners = [r for r in results if r is not None]
    assert winners == [2], f"expected exactly one new lease with token 2, got {winners}"


def test_expiring_claim_tokens_never_reused():
    clock = FakeClock()
    leases = LeaseManager(clock)
    issued = []
    for cycle in range(5):
        token = leases.acquire("forecast", f"w{cycle}", ttl=5)
        assert token is not None
        issued.append(token)
        if cycle % 2:
            assert leases.release("forecast", f"w{cycle}", token) is True
        else:
            clock.now += 5
    assert issued == sorted(set(issued)), f"tokens must strictly increase: {issued}"
    assert leases.acquire("antenna", "x", ttl=5) == 1, "each resource has its own tokens"
    assert leases.write("antenna", 1, "ok") is True
    assert leases.write("forecast", issued[-2], "stale") is False
    assert leases.read("antenna") == "ok" and leases.read("forecast") is None

    token = leases.acquire("forecast", "late", ttl=5)
    clock.now += 5
    assert leases.renew("forecast", "late", token, ttl=5) is False, "renewal at expiry is too late"
