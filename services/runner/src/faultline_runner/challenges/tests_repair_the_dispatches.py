"""Grading tests for challenge-repair-the-dispatches. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

import pytest
from solution import Record, digests, mismatched, point, repair, serialize


def base(n=1000):
    return {f"observation_{i}": Record(1, "ok") for i in range(n)}


def test_rd_serialization():
    assert serialize("a=b", Record(1, "c")) != serialize("a", Record(1, "b=c"))
    assert serialize("k", Record(1, None)) != serialize("k", Record(1, ""))
    assert serialize("k", Record(1, None)) != serialize("k", Record(1, "None"))
    assert serialize("k", Record(12, "x")) != serialize("k", Record(1, "2x"))
    assert serialize("k", Record(3, "kp 4.3")) == serialize("k", Record(3, "kp 4.3"))
    assert isinstance(serialize("k", Record(3, "日")), bytes)


def test_rd_digests():
    a = base(200)
    b = dict(reversed(list(a.items())))
    assert digests(a) == digests(b), "insertion order must not matter"
    assert len(digests(a, 7)) == 7 and len(set(digests({}, 4))) == 1
    assert mismatched(a, b) == []
    b["observation_5"] = Record(2, "kp 5.0")
    b["observation_150"] = Record(1, None)
    expected = sorted({point("observation_5") % 16, point("observation_150") % 16})
    assert mismatched(a, b) == expected
    assert mismatched(a, b, 1) == [0]
    for buckets in (0, -2, True, 4.0):
        with pytest.raises(ValueError):
            digests(a, buckets)


def test_rd_missing_and_stale():
    a, b = base(), base()
    a["observation_42"] = Record(5, "kp 4.3")  # B missed versions 2 to 5
    a["observation_1001"] = Record(1, "new")  # B never saw this key
    b["observation_7"] = Record(3, "kp 2.0")  # A is the stale one here
    report = repair(a, b)
    assert report.copied == 3 and report.conflicts == []
    assert a == b
    assert b["observation_42"] == Record(5, "kp 4.3") and a["observation_7"] == Record(3, "kp 2.0")


def test_rd_tombstones():
    a, b = base(10), base(10)
    a["observation_3"] = Record(2, None)  # deleted on A
    b.pop("observation_4")  # B lost the record entirely...
    a["observation_4"] = Record(2, None)  # ...and A holds its tombstone
    b["observation_5"] = Record(4, "rewritten")  # a later write beats an older tombstone
    a["observation_5"] = Record(3, None)
    report = repair(a, b)
    assert b["observation_3"] == Record(2, None), "a deletion spreads like a write"
    assert b["observation_4"] == Record(2, None), "missing is not the same as deleted"
    assert a["observation_5"] == Record(4, "rewritten")
    assert report.copied == 3 and a == b


def test_rd_conflicts():
    a, b = base(), base()
    a["observation_9"] = Record(4, "kp 2.0")
    b["observation_9"] = Record(4, "kp 6.0")
    a["observation_10"] = Record(2, None)
    b["observation_10"] = Record(2, "kp 1.0")
    a["observation_11"] = Record(3, "kp 3.3")
    report = repair(a, b)
    assert report.conflicts == ["observation_10", "observation_9"]
    assert a["observation_9"] == Record(4, "kp 2.0") and b["observation_9"] == Record(
        4, "kp 6.0"
    ), "a conflict is reported, never settled by comparing values"
    assert a["observation_10"] == Record(2, None) and b["observation_10"] == Record(2, "kp 1.0")
    assert b["observation_11"] == Record(3, "kp 3.3"), "repair carries on past a conflict"
    assert report.copied == 1


def test_rd_idempotent():
    a, b = base(), base()
    a["observation_1"] = Record(3, "x")
    b["observation_2"] = Record(2, None)
    a["observation_3"] = Record(2, "p")
    b["observation_3"] = Record(2, "q")
    first = repair(a, b)
    second = repair(a, b)
    assert first.copied == 2
    assert second.copied == 0 and second.conflicts == ["observation_3"]
    assert {k: v for k, v in a.items() if k != "observation_3"} == {
        k: v for k, v in b.items() if k != "observation_3"
    }


def test_rd_scans_only_suspect_buckets():
    a, b = base(), base()
    assert repair(a, b).compared == 0, "identical replicas need no record comparison"
    a["observation_42"] = Record(2, "kp 4.3")
    bucket = point("observation_42") % 64
    in_bucket = sum(1 for k in a if point(k) % 64 == bucket)
    report = repair(a, b, buckets=64)
    assert report.compared == in_bucket < 60
    assert report.copied == 1


def test_rd_randomized():
    rng = random.Random(324)  # noqa: S311 (test data)
    for _ in range(150):
        keys = [f"k{i}" for i in range(rng.randint(1, 30))]
        a = {k: Record(1, "v") for k in keys}
        b = dict(a)
        model_conflicts = set()
        for k in keys:
            roll = rng.random()
            if roll < 0.2:
                a[k] = Record(rng.randint(2, 5), rng.choice(["x", None]))
            elif roll < 0.4:
                b[k] = Record(rng.randint(2, 5), rng.choice(["y", None]))
            elif roll < 0.5:
                a.pop(k)
            elif roll < 0.55:
                v = rng.randint(2, 5)
                a[k], b[k] = Record(v, "p"), Record(v, "q")
                model_conflicts.add(k)
        expected = {}
        for k in a.keys() | b.keys():
            ra, rb = a.get(k), b.get(k)
            if k in model_conflicts:
                continue
            expected[k] = max((r for r in (ra, rb) if r is not None), key=lambda r: r.version)
        copies = sum(
            1 for k in a.keys() | b.keys() if a.get(k) != b.get(k) and k not in model_conflicts
        )
        report = repair(a, b, buckets=rng.choice([1, 4, 16]))
        assert sorted(report.conflicts) == report.conflicts == sorted(model_conflicts)
        assert report.copied == copies
        for k, rec in expected.items():
            assert a[k] == b[k] == rec
        assert repair(a, b).copied == 0
