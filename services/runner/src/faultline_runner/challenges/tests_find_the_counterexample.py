"""Grading tests for challenge-find-the-counterexample. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

from solution import find_counterexample, first_mismatch, generate_ops, model, shrink


class TokenBucket:
    def __init__(self, capacity, rate):
        self.capacity, self.rate, self.tokens = capacity, rate, capacity

    def advance(self, seconds):
        self.tokens = min(self.capacity, self.tokens + seconds * self.rate)

    def try_take(self):
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class NeverEmpties(TokenBucket):
    def try_take(self):
        return True


class RefillsToFull(TokenBucket):
    def advance(self, seconds):
        if seconds > 0:
            self.tokens = self.capacity


class NoCap(TokenBucket):
    def advance(self, seconds):
        self.tokens += seconds * self.rate


class OffByOneAtEmpty(TokenBucket):
    def try_take(self):
        if self.tokens >= 0:  # grants with zero left, then goes negative
            self.tokens -= 1
            return True
        return False


class DoubleRate(TokenBucket):
    def advance(self, seconds):
        self.tokens = min(self.capacity, self.tokens + 2 * seconds * self.rate)


class SaysYesWhenEmpty(TokenBucket):
    def try_take(self):
        super().try_take()
        return True  # the tokens are right; the answer is not


IMPOSTORS = [NeverEmpties, RefillsToFull, NoCap, OffByOneAtEmpty, DoubleRate, SaysYesWhenEmpty]


def fails(cls, capacity, rate):
    return lambda ops: first_mismatch(cls, capacity, rate, ops) is not None


def one_step(ops):
    candidates = [ops[:i] + ops[i + 1 :] for i in range(len(ops))]
    candidates += [
        [*ops[:i], ("advance", s - 1), *ops[i + 1 :]]
        for i, (op, s) in enumerate(ops)
        if op == "advance" and s > 0
    ]
    return candidates


def one_minimal(ops, still_fails):
    return not any(still_fails(c) for c in one_step(ops))


def test_fc_model():
    assert model(2, 1, []) == []
    ops = [("take", 0), ("take", 0), ("take", 0), ("advance", 1), ("advance", 5), ("take", 0)]
    assert model(2, 1, ops) == [(True, 1), (True, 0), (False, 0), (None, 1), (None, 2), (True, 1)]
    assert model(3, 0, [("take", 0), ("advance", 9)]) == [(True, 2), (None, 2)], "rate 0 adds none"


def test_fc_first_mismatch():
    ops = [("take", 0), ("take", 0), ("advance", 1)]
    assert first_mismatch(TokenBucket, 3, 1, ops) is None
    assert first_mismatch(NeverEmpties, 3, 1, ops) == 0, "tokens didn't drop"
    assert first_mismatch(RefillsToFull, 3, 1, ops) == 2
    assert first_mismatch(RefillsToFull, 3, 1, ops[1:]) is None, "2 + 1 = 3: no difference yet"
    assert first_mismatch(OffByOneAtEmpty, 1, 0, [("take", 0), ("take", 0)]) == 1
    assert first_mismatch(SaysYesWhenEmpty, 1, 0, [("take", 0), ("take", 0)]) == 1, (
        "compare try_take's answer too, not only the tokens"
    )


def test_fc_generate_ops():
    seeded = random.Random
    a = generate_ops(seeded(3), 25)
    assert a == generate_ops(seeded(3), 25), "the same seed, the same list"
    lists = [generate_ops(seeded(s), 25) for s in range(200)]
    assert all(len(ops) <= 25 for ops in lists)
    flat = [op for ops in lists for op in ops]
    assert {op for op, _ in flat} == {"take", "advance"}
    assert all(s == 0 for op, s in flat if op == "take")
    assert {s for op, s in flat if op == "advance"} == set(range(11)), "seconds 0 to 10"
    assert any(len(ops) == 0 for ops in lists) and any(len(ops) >= 20 for ops in lists)


def test_fc_shrink():
    ops = [("advance", 7), ("take", 0), ("advance", 3), ("take", 0), ("take", 0)]
    original = list(ops)
    calls = []

    def two_takes(candidate):
        return sum(op == "take" for op, _ in candidate) >= 2

    def at_least_two_takes(candidate):
        calls.append(list(candidate))
        return two_takes(candidate)

    at_least_two_takes.__wrapped__ = two_takes

    assert shrink(ops, at_least_two_takes) == [("take", 0), ("take", 0)]
    assert ops == original, "the input list is not changed"
    current = original
    for candidate in calls:  # replay: each call must be one step from the current list
        assert candidate in one_step(current), f"{candidate} is not one step from {current}"
        if at_least_two_takes.__wrapped__(candidate):
            current = candidate

    def needs_six_seconds(candidate):
        return sum(s for op, s in candidate if op == "advance") >= 6

    result = shrink([("advance", 9), ("take", 0)], needs_six_seconds)
    assert result == [("advance", 6)], "advances shrink by lowering seconds"


def test_fc_correct_bucket_passes():
    for seed in range(10):
        assert find_counterexample(TokenBucket, 3, 1, seed) is None, f"seed {seed}"
        assert find_counterexample(TokenBucket, 1, 0, seed, runs=50) is None
    assert find_counterexample(NeverEmpties, 3, 1, 0) is not None, "the search must search"


def test_fc_impostors_found():
    for cls in IMPOSTORS:
        for capacity, rate in ((3, 1), (4, 1)):  # at (2, 2) a refill to full is correct
            found = find_counterexample(cls, capacity, rate, seed=11)
            assert found is not None, f"{cls.__name__} not caught"
            assert fails(cls, capacity, rate)(found), f"{cls.__name__}: it must still fail"


def test_fc_counterexamples_minimal():
    for cls in IMPOSTORS:
        found = find_counterexample(cls, 3, 1, seed=5)
        assert one_minimal(found, fails(cls, 3, 1)), f"{cls.__name__}: {found} can shrink further"
    assert find_counterexample(NeverEmpties, 3, 1, seed=5) == [("take", 0)]
    assert find_counterexample(RefillsToFull, 3, 1, seed=5) == [
        ("take", 0),
        ("take", 0),
        ("advance", 1),
    ]


def test_fc_reproducible():
    for cls in IMPOSTORS:
        first = find_counterexample(cls, 3, 1, seed=42)
        assert first is not None and first == find_counterexample(cls, 3, 1, seed=42)
    state = random.getstate()
    find_counterexample(NoCap, 2, 1, seed=1)
    assert random.getstate() == state, "use random.Random(seed), not the global generator"
