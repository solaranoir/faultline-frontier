"""Grading tests for challenge-missing-update. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

import pytest
from solution import LaggingStore, Scheduler, StaleReadError


def make(delays, names=("analytics",)):
    """delays: {lsn: seconds} for every replica, or {(name, lsn): seconds}."""
    scheduler = Scheduler()

    def delay(name, lsn):
        return delays.get((name, lsn), delays.get(lsn, 0.0))

    return scheduler, LaggingStore(scheduler, list(names), delay)


def test_me_stale_then_applied():
    scheduler, store = make({1: 0.0, 2: 0.080})
    assert store.write("obs-17", "kp 4.3") == 1
    scheduler.run_until(0.0)
    assert store.write("obs-17", "kp 5.0") == 2
    assert store.primary_value("obs-17") == "kp 5.0", "the primary commits at once"
    scheduler.run_until(0.050)
    assert store.replica_value("analytics", "obs-17") == "kp 4.3"
    assert store.applied("analytics") == 1
    scheduler.run_until(0.080)
    assert store.replica_value("analytics", "obs-17") == "kp 5.0"
    assert store.applied("analytics") == 2


def test_me_missing_new_value():
    scheduler, store = make({1: 0.080})
    store.write("obs-18", "kp 6.1")
    scheduler.run_until(0.079)
    assert store.replica_value("analytics", "obs-18") is None
    assert store.read("analytics", "obs-18") is None, "min_lsn 0 accepts any state"
    scheduler.run_until(0.080)
    assert store.replica_value("analytics", "obs-18") == "kp 6.1"


def test_me_out_of_order():
    scheduler, store = make({1: 0.0, 2: 0.090, 3: 0.030, 4: 0.030})
    store.write("obs-17", "kp 4.3")
    store.write("obs-17", "kp 5.0")
    store.write("obs-17", "kp 5.2")
    store.write("obs-18", "kp 6.1")
    scheduler.run_until(0.050)
    assert store.replica_value("analytics", "obs-17") == "kp 4.3", "LSN 3 waits for LSN 2"
    assert store.replica_value("analytics", "obs-18") is None, "so does LSN 4, on another key"
    assert store.applied("analytics") == 1
    scheduler.run_until(0.090)
    assert store.replica_value("analytics", "obs-17") == "kp 5.2"
    assert store.replica_value("analytics", "obs-18") == "kp 6.1"
    assert store.applied("analytics") == 4


def test_me_replicas_are_independent():
    scheduler, store = make({("fast", 1): 0.010, ("slow", 1): 0.500}, names=("fast", "slow"))
    store.write("obs-17", "kp 4.3")
    scheduler.run_until(0.020)
    assert store.replica_value("fast", "obs-17") == "kp 4.3"
    assert store.replica_value("slow", "obs-17") is None
    assert (store.applied("fast"), store.applied("slow")) == (1, 0)
    with pytest.raises(ValueError):
        LaggingStore(Scheduler(), ["a", "a"], lambda n, lsn: 0.0)
    with pytest.raises(ValueError):
        LaggingStore(Scheduler(), [], lambda n, lsn: 0.0)


def test_me_barrier_waits_only_as_long_as_needed():
    scheduler, store = make({1: 0.0, 2: 0.500})
    store.write("obs-17", "kp 4.3")
    scheduler.run_until(1.0)
    lsn = store.write("obs-17", "kp 5.0")
    assert store.read("analytics", "obs-17", min_lsn=lsn, timeout=2.0) == "kp 5.0"
    assert scheduler.now == pytest.approx(1.5), "the read returns when LSN 2 is applied"
    assert store.read("analytics", "obs-17", min_lsn=1) == "kp 5.0", "already past: no wait"
    assert scheduler.now == pytest.approx(1.5)


def test_me_barrier_timeout():
    scheduler, store = make({1: 0.0, 2: 0.500, 3: 0.100})
    store.write("obs-17", "kp 4.3")
    scheduler.run_until(1.0)
    lsn = store.write("obs-17", "kp 5.0")
    store.write("obs-18", "kp 6.1")
    with pytest.raises(StaleReadError):
        store.read("analytics", "obs-17", min_lsn=lsn, timeout=0.2)
    assert scheduler.now == pytest.approx(1.2), "give up at the deadline, not before or after"
    assert store.applied("analytics") == 1, "nothing due after the deadline ran"
    with pytest.raises(StaleReadError):
        store.read("analytics", "obs-17", min_lsn=lsn)
    assert scheduler.now == pytest.approx(1.2), "timeout 0: answer or refuse at once"
    assert store.read("analytics", "obs-17", min_lsn=lsn, timeout=0.3) == "kp 5.0", (
        "due exactly at the deadline counts"
    )
    assert scheduler.now == pytest.approx(1.5)


def test_me_validation():
    scheduler, store = make({1: 1.0})
    store.write("k", "v")
    for kwargs in ({"min_lsn": 2}, {"min_lsn": -1}, {"min_lsn": True}, {"timeout": -0.1}):
        with pytest.raises(ValueError):
            store.read("analytics", "k", **kwargs)
    with pytest.raises(ValueError):
        store.read("nobody", "k")
    assert scheduler.now == 0.0, "a refused read doesn't move time"
    bad = LaggingStore(Scheduler(), ["a"], lambda n, lsn: -1.0)
    with pytest.raises(ValueError):
        bad.write("k", "v")
    assert bad.lsn == 0 and bad.primary_value("k") is None, "a refused write commits nothing"


def test_me_randomized():
    rng = random.Random(334)  # noqa: S311 (test data)
    for trial in range(150):
        names = [f"r{i}" for i in range(rng.randint(1, 3))]
        table = {}
        scheduler, store = make(table, names=names)
        log = []
        arrivals = {}
        delivered = set()

        def run_model(until, delivered=delivered, arrivals=arrivals):
            delivered.update(k for k, t in arrivals.items() if t <= until)

        def applied(name, delivered=delivered):
            n = 0
            while (name, n + 1) in delivered:
                n += 1
            return n

        for step in range(25):
            action = rng.random()
            if action < 0.45:
                lsn = store.lsn + 1
                for name in names:
                    table[(name, lsn)] = rng.choice([0.0, 0.1, 0.2, 0.5, 1.0])
                    arrivals[(name, lsn)] = scheduler.now + table[(name, lsn)]
                key, value = rng.choice("ab"), f"v{step}"
                assert store.write(key, value) == lsn
                log.append((key, value))
            elif action < 0.7:
                until = scheduler.now + rng.choice([0.05, 0.1, 0.3])
                scheduler.run_until(until)
                run_model(until)
            else:
                name, key = rng.choice(names), rng.choice("ab")
                min_lsn = rng.randint(0, store.lsn)
                timeout = rng.choice([0.0, 0.1, 0.4])
                start = scheduler.now
                behind = applied(name) < min_lsn
                if not behind:
                    needed = start
                else:
                    needed = max(arrivals[(name, i)] for i in range(applied(name) + 1, min_lsn + 1))
                try:
                    got = store.read(name, key, min_lsn=min_lsn, timeout=timeout)
                except StaleReadError:
                    assert needed > start + timeout, (trial, step)
                    assert scheduler.now == pytest.approx(start + timeout)
                    run_model(start + timeout)
                    continue
                assert needed <= start + timeout, (trial, step)
                assert scheduler.now == pytest.approx(needed)
                if behind:
                    run_model(needed)  # it ran deliveries due by then, even ones due now
                for name_ in names:
                    assert store.applied(name_) == applied(name_), (trial, step)
                expected = None
                for k, v in log[: applied(name)]:
                    if k == key:
                        expected = v
                assert got == expected, (trial, step)
