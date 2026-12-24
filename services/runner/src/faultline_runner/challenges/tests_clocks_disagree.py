"""Grading tests for challenge-clocks-disagree. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

import pytest
from solution import Deadline, LamportClock, VectorClock, compare


class Clocks:
    def __init__(self):
        self.wall_now = 1_800_000_000.0
        self.mono_now = 5_000.0

    def wall(self):
        return self.wall_now

    def monotonic(self):
        return self.mono_now


def test_cd_lamport_rules():
    a, b = LamportClock(), LamportClock()
    assert (a.local(), a.local()) == (1, 2)
    sent = a.send()
    assert sent == 3
    assert b.receive(sent) == 4, "max(0, 3) + 1"
    assert b.local() == 5
    assert a.receive(2) == 4, "an older message still counts as an event"
    for bad in (0, -1, True, "3", 3.0):
        with pytest.raises(ValueError):
            a.receive(bad)
    assert a.time == 4, "a rejected message changes nothing"


def test_cd_lamport_is_not_causality():
    a, b = LamportClock(), LamportClock()
    b.local()
    b.local()
    assert a.local() < b.local(), "concurrent events still get ordered numbers"


def test_cd_vector_clocks():
    a, b = VectorClock("a"), VectorClock("b")
    assert a.local() == {"a": 1}
    stamp = a.send()
    assert stamp == {"a": 2}
    assert b.receive(stamp) == {"a": 2, "b": 1}
    stamp["a"] = 99
    assert b.local() == {"a": 2, "b": 2}, "a returned stamp is a copy"
    reply = b.send()
    reply["b"] = 99
    assert a.receive({"a": 2, "b": 3}) == {"a": 3, "b": 3}


def test_cd_compare():
    assert compare({"a": 1}, {"a": 1}) == "equal"
    assert compare({}, {}) == "equal"
    assert compare({"a": 1}, {"a": 2, "b": 1}) == "before"
    assert compare({"a": 2, "b": 1}, {"a": 1}) == "after"
    assert compare({"a": 2}, {"a": 1, "b": 1}) == "concurrent"
    assert compare({"a": 1, "b": 0}, {"a": 1}) == "equal", "a missing name counts as 0"


def test_cd_deadline_ignores_wall_jumps():
    c = Clocks()
    d = Deadline(2.0, monotonic=c.monotonic, wall=c.wall)
    assert d.started_at_wall == 1_800_000_000.0
    c.wall_now += 3600
    assert not d.expired() and d.remaining() == 2.0, "a wall jump forward changes nothing"
    c.wall_now -= 7200
    c.mono_now += 2.0
    assert d.expired(), "a wall jump back doesn't extend it"


def test_cd_deadline_boundary():
    c = Clocks()
    d = Deadline(2.0, monotonic=c.monotonic, wall=c.wall)
    c.mono_now += 1.5
    assert d.remaining() == 0.5 and not d.expired()
    c.mono_now += 0.5
    assert d.expired(), "expired at exactly the deadline"
    c.mono_now += 10
    assert d.remaining() == 0.0, "never negative"


def test_cd_randomized_causality():
    names = ["a", "b", "c"]
    for seed in range(120):
        rng = random.Random(7300 + seed)  # noqa: S311 (test data)
        vclocks = {n: VectorClock(n) for n in names}
        lclocks = {n: LamportClock() for n in names}
        events = []  # (process, vector stamp, lamport time)
        parents = []  # direct causal predecessors of each event, by index
        last = dict.fromkeys(names)
        in_flight = []  # (sender event index, vector stamp, lamport time)
        for _ in range(rng.randint(5, 30)):
            p = rng.choice(names)
            preds = [last[p]] if last[p] is not None else []
            if in_flight and rng.random() < 0.4:
                src, vstamp, ltime = in_flight.pop(rng.randrange(len(in_flight)))
                v, lt = vclocks[p].receive(vstamp), lclocks[p].receive(ltime)
                preds.append(src)
            elif rng.random() < 0.5:
                v, lt = vclocks[p].send(), lclocks[p].send()
                in_flight.append((len(events), v, lt))
            else:
                v, lt = vclocks[p].local(), lclocks[p].local()
            events.append((p, v, lt))
            parents.append(preds)
            last[p] = len(events) - 1

        def ancestors(i, parents=parents):
            seen, stack = set(), list(parents[i])
            while stack:
                j = stack.pop()
                if j not in seen:
                    seen.add(j)
                    stack.extend(parents[j])
            return seen

        for j in range(len(events)):
            before_j = ancestors(j)
            for i in range(len(events)):
                if i == j:
                    continue
                expected = (
                    "before" if i in before_j else ("after" if j in ancestors(i) else "concurrent")
                )
                assert compare(events[i][1], events[j][1]) == expected, f"seed {seed}"
                if expected == "before":
                    assert events[i][2] < events[j][2], f"seed {seed}: Lamport order"
