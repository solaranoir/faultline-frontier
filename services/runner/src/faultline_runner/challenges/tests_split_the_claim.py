"""Grading tests for challenge-split-the-claim. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random
from collections import Counter

import pytest
from solution import Router, drain_seconds, hot_keys, point

HOT = "KK7QEA"


def workload(n=100_000, seed=7):
    rng = random.Random(seed)  # noqa: S311 - a reproducible synthetic workload
    others = [f"K{i:04d}" for i in range(2_000)]
    return [HOT if rng.random() < 0.40 else rng.choice(others) for _ in range(n)]


def loads_for(router, keys):
    return Counter(router.partition(key, f"evt-{i}") for i, key in enumerate(keys))


def test_sc_validation():
    for bad in (0, -1, 2.0, True, "8"):
        with pytest.raises(ValueError):
            Router(bad)
    for hot in ({HOT: 1}, {HOT: True}, {HOT: 2.0}, {"": 4}, {3: 4}):
        with pytest.raises(ValueError):
            Router(8, hot)
    for workers in (0, True, 1.5):
        with pytest.raises(ValueError):
            drain_seconds({0: 1}, workers, 1)
    for rate in (0, -1, True, "1"):
        with pytest.raises(ValueError):
            drain_seconds({0: 1}, 1, rate)
    for share in (0, 1.5, True, "0.5"):
        with pytest.raises(ValueError):
            hot_keys({"a": 1}, share)
    assert Router(1).partitions == 1


def test_sc_model():
    loads = {0: 600, 1: 200, 2: 200, 3: 1_000}
    assert drain_seconds(loads, 1, 100) == 20.0
    assert drain_seconds(loads, 2, 100) == 12.0  # worker 1 owns partitions 1 and 3
    assert drain_seconds(loads, 4, 100) == 10.0  # floor: one worker per partition
    assert drain_seconds(loads, 8, 100) == 10.0  # workers beyond partitions sit idle
    assert drain_seconds(loads, 4, 250.0) == 4.0
    assert drain_seconds({}, 3, 10) == 0.0


def test_sc_experiment():
    keys = workload()
    plain = loads_for(Router(8), keys)
    assert max(plain.values()) == 47_985
    times = {w: drain_seconds(plain, w, 1_000) for w in (2, 4, 8, 16)}
    assert times == {2: 72.398, 4: 56.392, 8: 47.985, 16: 47.985}
    salted = loads_for(Router(8, {HOT: 8}), keys)
    assert sum(salted.values()) == 100_000
    assert drain_seconds(salted, 8, 1_000) == max(salted.values()) / 1_000
    assert drain_seconds(salted, 8, 1_000) < 0.7 * times[8]
    assert drain_seconds(salted, 16, 1_000) == drain_seconds(salted, 8, 1_000)


def test_sc_normal_keys():
    router = Router(8, {HOT: 4})
    for key in ("K0001", "K1999", "W1AW"):
        assert router.salted_key(key, "evt-1") == key
        assert {router.partition(key, f"evt-{i}") for i in range(50)} == {point(key) % 8}
        assert router.read_keys(key) == [key]
        assert router.read_partitions(key) == [point(key) % 8]
        assert router.effective_partitions(key) == 1
        assert router.keeps_order(key) is True
    assert router.keeps_order(HOT) is False


def test_sc_stable_routing():
    first, second = Router(8, {HOT: 8}), Router(8, {HOT: 8})
    for i in range(200):
        event = f"evt-{i}"
        salted = first.salted_key(HOT, event)
        assert salted == f"{HOT}#{point(event) % 8}"
        assert first.salted_key(HOT, event) == salted  # a retry routes the same way
        assert second.partition(HOT, event) == first.partition(HOT, event) == point(salted) % 8


def test_sc_salt_spread():
    router = Router(16, {HOT: 4, "N0CALL": 3})
    used = Counter(router.salted_key(HOT, f"evt-{i}") for i in range(4_000))
    assert set(used) == {f"{HOT}#{i}" for i in range(4)}
    assert all(800 <= n <= 1_200 for n in used.values())
    assert {router.salted_key("N0CALL", f"e{i}") for i in range(300)} == {
        f"N0CALL#{i}" for i in range(3)
    }
    for i in range(100):
        assert router.partition(HOT, f"evt-{i}") in router.read_partitions(HOT)


def test_sc_fan_out():
    router = Router(8, {HOT: 8})
    assert router.read_keys(HOT) == [f"{HOT}#{i}" for i in range(8)]
    expected = sorted({point(f"{HOT}#{i}") % 8 for i in range(8)})
    assert router.read_partitions(HOT) == expected == [0, 1, 2, 6]
    assert router.effective_partitions(HOT) == 4  # eight salts, four partitions
    wide = Router(1_000, {HOT: 8})
    assert wide.effective_partitions(HOT) == 8
    assert Router(1, {HOT: 8}).read_partitions(HOT) == [0]


def test_sc_hot_detection():
    counts = Counter(workload(20_000))
    assert hot_keys(counts, 0.3) == [HOT]
    assert hot_keys(counts, 0.5) == []
    assert hot_keys({"b": 30, "a": 30, "c": 40}, 0.3) == ["c", "a", "b"]
    assert hot_keys({"a": 1}, 1) == ["a"]
    assert hot_keys({}, 0.1) == []
    assert hot_keys({"a": 0, "b": 0}, 0.5) == []
