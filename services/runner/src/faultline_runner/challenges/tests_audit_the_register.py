"""Grading tests for challenge-audit-the-register. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random
from itertools import permutations

import pytest
from solution import Op, Recorder, linearization, validate


class Clock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def legal(order, history, initial):
    """Independent check of a witness."""
    if sorted(order) != sorted(history):
        return False
    for i, a in enumerate(order):
        for b in order[i + 1 :]:
            if b.end < a.start:
                return False
    current = initial
    for op in order:
        if op.kind == "write":
            current = op.value
        elif op.value != current:
            return False
    return True


def brute(history, initial):
    return any(legal(list(p), history, initial) for p in permutations(history))


def test_ar_recorder_intervals():
    clock = Clock()
    rec = Recorder(clock)
    w = rec.invoke("A", "write", 20)
    clock.now = 1.0
    r = rec.invoke("B", "read")
    clock.now = 2.5
    rec.complete(r, 10)
    clock.now = 3.0
    rec.complete(w)
    assert rec.history() == [Op("A", "write", 20, 0.0, 3.0), Op("B", "read", 10, 1.0, 2.5)]
    assert rec.pending() == []
    p = rec.invoke("C", "write", 30)
    assert rec.pending() == [p]
    assert len(rec.history()) == 2, "pending operations stay out of history()"


def test_ar_recorder_rules():
    rec = Recorder(Clock())
    for args in (("A", "cas", 1), ("A", "write"), ("A", "read", 3)):
        with pytest.raises(ValueError):
            rec.invoke(*args)
    a = rec.invoke("A", "write", 1)
    with pytest.raises(ValueError):
        rec.invoke("A", "read")  # one client, one operation at a time
    with pytest.raises(ValueError):
        rec.complete(a, 5)  # a write completes without a value
    rec.complete(a)
    with pytest.raises(ValueError):
        rec.complete(a)  # already complete
    with pytest.raises(ValueError):
        rec.complete(99)
    r = rec.invoke("A", "read")
    with pytest.raises(ValueError):
        rec.complete(r)  # a read must report what it returned
    rec.complete(r, 0)
    assert [op.value for op in rec.history()] == [1, 0], "0 is a value, not 'none'"


def test_ar_overlapping_histories_are_legal():
    for seen in (10, 20):
        history = [Op("A", "write", 20, 0.0, 2.0), Op("B", "read", seen, 1.0, 3.0)]
        order = linearization(history, 10)
        assert order is not None and legal(order, history, 10), seen
    history = [
        Op("A", "write", 20, 0.0, 4.0),
        Op("B", "read", 20, 1.0, 2.0),
        Op("C", "read", 10, 0.5, 1.5),
    ]
    assert [op.client for op in linearization(history, 10)] == ["C", "A", "B"]
    assert linearization([], 10) == []


def test_ar_stale_read_is_illegal():
    history = [Op("A", "write", 20, 0.0, 1.0), Op("B", "read", 10, 2.0, 3.0)]
    assert linearization(history, 10) is None
    history = [Op("A", "write", 20, 0.0, 1.0), Op("B", "read", 10, 1.0, 3.0)]
    assert linearization(history, 10) is not None, (
        "touching intervals overlap: end == start is not 'before'"
    )
    history = [Op("B", "read", 99, 0.0, 1.0)]
    assert linearization(history, 10) is None, "nobody wrote 99"


def test_ar_audit_new_old_inversion():
    clock = Clock()
    rec = Recorder(clock)
    w = rec.invoke("writer", "write", 20)  # a slow write, reaching replicas one by one
    clock.now = 1.0
    r1 = rec.invoke("reader-1", "read")
    clock.now = 2.0
    rec.complete(r1, 20)  # read a quorum with the updated replica
    clock.now = 3.0
    r2 = rec.invoke("reader-2", "read")
    clock.now = 4.0
    rec.complete(r2, 10)  # read a quorum without it
    clock.now = 10.0
    rec.complete(w)
    history = rec.history()
    assert linearization(history, 10) is None
    assert linearization([history[0], history[1]], 10) is not None
    assert linearization([history[0], history[2]], 10) is not None


def test_ar_validation():
    for history in ([Op("A", "cas", 1, 0.0, 1.0)], [Op("A", "write", 1, 2.0, 1.0)]):
        with pytest.raises(ValueError):
            validate(history)
        with pytest.raises(ValueError):
            linearization(history, 0)
    validate([Op("A", "read", 0, 1.0, 1.0)])


def random_history(rng, n_ops, linearizable):
    clients = ["A", "B", "C"]
    ops, t = [], {c: 0.0 for c in clients}
    current, points = 0, []
    for i in range(n_ops):
        c = rng.choice(clients)
        start = t[c] + rng.choice([0.0, 0.5, 1.0])
        end = start + rng.choice([0.5, 1.0, 2.0, 4.0])
        t[c] = end + 0.1
        point = rng.uniform(start, end)
        kind = rng.choice(["read", "write"])
        points.append((point, i, c, kind, start, end))
    value_of = {}
    for _point, i, _c, kind, _start, _end in sorted(points):
        if kind == "write":
            current = len(value_of) + 1
            value_of[i] = current
        else:
            value_of[i] = current
    for _point, i, c, kind, start, end in sorted(points, key=lambda p: p[1]):
        ops.append(Op(c, kind, value_of[i], start, end))
    if not linearizable:
        reads = [k for k, op in enumerate(ops) if op.kind == "read"]
        if reads:
            k = rng.choice(reads)
            ops[k] = ops[k]._replace(value=rng.randint(0, len(ops)))
    return ops


def test_ar_randomized():
    rng = random.Random(334)  # noqa: S311 (test data)
    for trial in range(300):
        history = random_history(rng, rng.randint(1, 6), linearizable=trial % 2 == 0)
        expected = brute(history, 0)
        if trial % 2 == 0:
            assert expected, "generated from a register, so linearizable"
        order = linearization(history, 0)
        assert (order is not None) == expected, (trial, history)
        if order is not None:
            assert legal(order, history, 0), (trial, history)
