"""Grading tests for challenge-missing-dispatch. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

import pytest
from solution import BufferFull, ConflictingEvent, SequenceBuffer


class FakeClock:
    def __init__(self):
        self.now = 100.0

    def __call__(self):
        return self.now


def make(**kwargs):
    clock = FakeClock()
    kwargs.setdefault("gap_timeout", 30.0)
    return clock, SequenceBuffer(clock, **kwargs)


def test_rb_releases_in_order():
    _, buffer = make()
    assert buffer.checkpoint == 0
    assert buffer.offer(3, "c") == ("buffered", [])
    assert buffer.offer(1, "a") == ("released", ["a"])
    assert buffer.checkpoint == 1
    assert buffer.offer(2, "b") == ("released", ["b", "c"])
    assert buffer.checkpoint == 3
    assert buffer.offer(4, "d") == ("released", ["d"])


def test_rb_late_copies_and_duplicates_never_block():
    _, buffer = make()
    buffer.offer(1, "a")
    assert buffer.offer(1, "a") == ("already-released", []), "a late copy is dropped"
    assert buffer.offer(3, "c") == ("buffered", [])
    assert buffer.offer(3, "c") == ("duplicate", [])
    assert buffer.offer(2, "b") == ("released", ["b", "c"]), "each payload is released once"
    assert buffer.offer(2, "b") == ("already-released", [])
    assert buffer.offer(4, "d") == ("released", ["d"]), "nothing stale is left blocking"


def test_rb_conflicts_and_unorderable_payloads():
    _, buffer = make()
    buffer.offer(2, {"amount": 5})
    with pytest.raises(ConflictingEvent):
        buffer.offer(2, {"amount": 7})
    assert buffer.offer(2, {"amount": 5}) == ("duplicate", []), "the first payload is kept"
    assert buffer.offer(3, {"amount": 1}) == ("buffered", []), "dict payloads are never compared"
    assert buffer.offer(1, {"amount": 9}) == (
        "released",
        [{"amount": 9}, {"amount": 5}, {"amount": 1}],
    )


def test_rb_capacity():
    _, buffer = make(capacity=2)
    buffer.offer(3, "c")
    buffer.offer(4, "d")
    with pytest.raises(BufferFull):
        buffer.offer(5, "e")
    assert buffer.offer(4, "d") == ("duplicate", []), "a full buffer still recognizes duplicates"
    assert buffer.offer(1, "a") == ("released", ["a"]), "the next event is always accepted"
    with pytest.raises(BufferFull):
        buffer.offer(5, "e")  # 3 and 4 still wait behind 2
    assert buffer.offer(2, "b") == ("released", ["b", "c", "d"])
    assert buffer.offer(5, "e") == ("released", ["e"]), "the refused event was never stored"


def test_rb_start_and_validation():
    _, buffer = make(start=41)
    assert buffer.checkpoint == 40
    assert buffer.offer(40, "old") == ("already-released", [])
    for bad in (0, -1, True, "41", 41.0):
        with pytest.raises(ValueError):
            buffer.offer(bad, "x")
    assert buffer.offer(41, "x") == ("released", ["x"])
    other = make()[1]
    assert other.offer(2, "b") == ("buffered", []), "each buffer has its own sequence"


def test_rb_gap_timeout():
    clock, buffer = make()
    buffer.offer(1, "a")
    assert buffer.stalled() is None
    buffer.offer(3, "c")  # 2 is missing from 100.0
    clock.now = 129.9
    assert buffer.stalled() is None
    clock.now = 130.0
    assert buffer.stalled() == 2, "stalled once the gap is gap_timeout old"
    buffer.offer(5, "e")  # a later arrival doesn't restart the gap's clock
    assert buffer.stalled() == 2
    clock.now = 140.0
    buffer.offer(2, "b")  # releases 2 and 3; a new gap at 4 opens now
    assert buffer.stalled() is None
    clock.now = 170.0
    assert buffer.stalled() == 4
    buffer.offer(4, "d")
    assert buffer.stalled() is None, "no gap once nothing is waiting"


def test_rb_recovery():
    _, buffer = make()
    buffer.offer(3, "c")
    asked = []

    def unavailable(seq):
        asked.append(seq)
        return None

    assert buffer.recover(unavailable) == ("unavailable", [])
    assert asked == [1] and buffer.checkpoint == 0, "never skip on your own"
    assert buffer.offer(3, "c") == ("duplicate", []), "waiting events are kept"
    assert buffer.recover({1: "a", 2: "b"}.get) == ("released", ["a"])
    assert buffer.recover({2: "b"}.get) == ("released", ["b", "c"])


def test_rb_skip():
    clock, buffer = make()
    buffer.offer(2, "b")
    buffer.offer(3, "c")
    with pytest.raises(ValueError):
        buffer.skip(2, "not missing")
    with pytest.raises(ValueError):
        buffer.skip(4, "not next")
    assert buffer.skipped == []
    assert buffer.skip(1, "expired at source") == ["b", "c"]
    assert buffer.skipped == [(1, "expired at source")]
    assert buffer.checkpoint == 3 and buffer.stalled() is None
    buffer.offer(6, "f")
    clock.now = 200.0
    assert buffer.skip(4, "reconciled") == [] and buffer.stalled() is None
    clock.now = 230.0
    assert buffer.stalled() == 5, "skipping restarts the gap clock if events still wait"


def test_rb_randomized():
    for seed in range(150):
        rng = random.Random(4000 + seed)  # noqa: S311 (test data)
        start = rng.randint(1, 50)
        count = rng.randint(1, 40)
        seqs = list(range(start - 3, start + count))
        offers = [s for s in seqs if s >= 1 for _ in range(rng.randint(0, 2))]
        rng.shuffle(offers)
        _, buffer = make(start=start, capacity=10_000)
        released, outcomes = [], []
        for s in offers:
            outcome, out = buffer.offer(s, f"p{s}")
            outcomes.append(outcome)
            released += out
        offered = set(offers)
        run = 0
        while start + run in offered:
            run += 1
        assert released == [f"p{s}" for s in range(start, start + run)], f"seed {seed}"
        assert buffer.checkpoint == start + run - 1, f"seed {seed}"
        assert outcomes.count("buffered") + outcomes.count("released") == len(
            {s for s in offered if s >= start}
        ), f"seed {seed}"
