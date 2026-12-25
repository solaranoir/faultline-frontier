"""Grading tests for challenge-place-the-keys. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import pytest
from solution import HashRing, moved_keys, point

KEYS = [f"CALL{i:05d}" for i in range(10_000)]


def toy(table):
    """A position function from a table, so a test can place every point by hand."""
    return lambda label: table[label]


def test_pk_validation():
    for nodes in ([], ["a", ""], ["a", "a"], ["a", 7]):
        with pytest.raises(ValueError):
            HashRing(nodes)
    for vnodes in (0, -1, True, 2.0):
        with pytest.raises(ValueError):
            HashRing(["a", "b"], vnodes=vnodes)
    ring = HashRing(iter(["b", "a"]), vnodes=1)
    assert ring.nodes == ("a", "b")


def test_pk_exact_match_and_wraparound():
    table = {
        "a#0": 100,
        "b#0": 200,
        "c#0": 300,
        "k-low": 5,
        "k-a": 100,
        "k-mid": 150,
        "k-b": 200,
        "k-c": 300,
        "k-top": 301,
        "k-max": 2**64 - 1,
    }
    ring = HashRing(["a", "b", "c"], vnodes=1, position=toy(table))
    assert ring.owner("k-low") == "a"
    assert ring.owner("k-a") == "a", "a key exactly on a point belongs to that point"
    assert ring.owner("k-mid") == "b"
    assert ring.owner("k-b") == "b"
    assert ring.owner("k-c") == "c"
    assert ring.owner("k-top") == "a", "past the highest point, ownership wraps to the lowest"
    assert ring.owner("k-max") == "a"
    table.update({"d#0": 250, "k-240": 240})
    grown = ring.with_node("d")
    assert grown.owner("k-240") == "d", "a new ring keeps the same position function"
    assert grown.owner("k-c") == "c" and ring.owner("k-240") == "c"
    assert grown.without_node("d").owner("k-240") == "c"


def test_pk_collisions():
    table = {"zed#0": 100, "amy#0": 100, "bob#0": 500, "k-on": 100, "k-before": 50, "k-after": 101}
    for order in (["zed", "amy", "bob"], ["bob", "amy", "zed"]):
        ring = HashRing(order, vnodes=1, position=toy(table))
        assert ring.owner("k-on") == "amy", "a shared position belongs to the lower name"
        assert ring.owner("k-before") == "amy"
        assert ring.owner("k-after") == "bob"
        assert ring.preference_list("k-on", 3) == ["amy", "zed", "bob"]


def test_pk_deterministic():
    a = HashRing(["n1", "n2", "n3"])
    b = HashRing(["n3", "n1", "n2"])
    assert all(a.owner(k) == b.owner(k) for k in KEYS[:2000])
    assert point("CALL00042") == point("CALL00042")
    assert HashRing(["n1", "n2", "n3"], vnodes=1).owner("CALL00042") in {"n1", "n2", "n3"}


def test_pk_adding_moves_only_to_newcomer():
    four = HashRing(["n1", "n2", "n3", "n4"])
    five = four.with_node("n5")
    assert four.nodes == ("n1", "n2", "n3", "n4"), "with_node returns a new ring"
    moved = moved_keys(four, five, KEYS)
    assert all(new == "n5" for _, new in moved.values()), "keys move only to the newcomer"
    assert all(four.owner(k) == old for k, (old, _) in moved.items())
    assert set(moved) == {k for k in KEYS if five.owner(k) == "n5"}
    assert 0.12 * len(KEYS) < len(moved) < 0.28 * len(KEYS)
    with pytest.raises(ValueError):
        five.with_node("n5")


def test_pk_removing_moves_only_from_departed():
    five = HashRing(["n1", "n2", "n3", "n4", "n5"])
    four = five.without_node("n3")
    assert five.nodes == ("n1", "n2", "n3", "n4", "n5")
    moved = moved_keys(five, four, KEYS)
    assert all(old == "n3" for old, _ in moved.values()), "only the departed node's keys move"
    assert set(moved) == {k for k in KEYS if five.owner(k) == "n3"}
    assert len({new for _, new in moved.values()}) > 1, "its keys spread over the survivors"
    with pytest.raises(ValueError):
        four.without_node("n3")
    assert moved_keys(five, five, KEYS) == {}


def test_pk_balance():
    counts = {}
    ring = HashRing(["n1", "n2", "n3", "n4"], vnodes=100)
    for k in KEYS:
        counts[ring.owner(k)] = counts.get(ring.owner(k), 0) + 1
    assert set(counts) == {"n1", "n2", "n3", "n4"}
    assert all(2000 <= c <= 3000 for c in counts.values()), counts
    single = HashRing(["n1", "n2", "n3", "n4"], vnodes=1)
    singles = sorted(sum(single.owner(k) == n for k in KEYS) for n in single.nodes)
    assert singles[-1] - singles[0] > 1500, "one point per node is badly unbalanced"


def test_pk_preference_list():
    ring = HashRing(["n1", "n2", "n3", "n4", "n5"], vnodes=20)
    for key in KEYS[:500]:
        prefs = ring.preference_list(key, 3)
        assert len(prefs) == 3 and len(set(prefs)) == 3
        assert prefs[0] == ring.owner(key)
        assert ring.preference_list(key, 5)[:3] == prefs
    table = {"a#0": 10, "a#1": 20, "b#0": 30, "c#0": 40, "c#1": 50, "b#1": 60, "k": 35}
    small = HashRing(["a", "b", "c"], vnodes=2, position=toy(table))
    assert small.preference_list("k", 3) == ["c", "b", "a"], (
        "skip c's second point, then wrap past the top"
    )
    assert small.preference_list("k", 2) == ["c", "b"]
    for n in (0, 4, True, 2.0):
        with pytest.raises(ValueError):
            small.preference_list("k", n)
