"""Grading tests for challenge-establish-the-quorum. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random
from itertools import combinations

import pytest
from solution import ConflictError, QuorumError, QuorumStore, Replica, Stamped


def cluster(n=5, down=()):
    replicas = [Replica(f"r{i}") for i in range(n)]
    for i in down:
        replicas[i].up = False
    return replicas


def test_eq_validation():
    for w, r in ((0, 5), (6, 3), (3, 0), (3, 6), (True, 5), (3, 3.0), (2, 3), (1, 1)):
        with pytest.raises(ValueError):
            QuorumStore(cluster(), w=w, r=r)
    with pytest.raises(ValueError):
        QuorumStore([], w=1, r=1)
    with pytest.raises(ValueError):
        QuorumStore([Replica("a"), Replica("a")], w=2, r=1)
    QuorumStore(cluster(), w=3, r=3)
    QuorumStore(cluster(), w=5, r=1)
    QuorumStore(cluster(1), w=1, r=1)


def test_eq_write_acknowledgments():
    replicas = cluster()
    store = QuorumStore(replicas, w=3, r=3)
    assert store.put("kp", "4.3") == (1, 5)
    replicas[3].up = replicas[4].up = False
    assert store.put("kp", "5.0") == (2, 3)
    assert [rep.data["kp"].version for rep in replicas] == [2, 2, 2, 1, 1], (
        "down replicas keep their copy"
    )
    assert store.put("obs", "x") == (1, 3), "versions are per key"
    assert "obs" not in replicas[3].data and "obs" not in replicas[4].data
    assert all(type(rep.data["kp"]) is Stamped for rep in replicas)


def test_eq_partial_failure():
    replicas = cluster(down=(2, 3, 4))
    store = QuorumStore(replicas, w=3, r=3)
    with pytest.raises(QuorumError):
        store.put("kp", "5.0")
    assert replicas[0].data["kp"] == Stamped(1, "5.0"), (
        "a failed write stays applied where it landed"
    )
    assert "kp" not in replicas[2].data
    for rep in replicas:
        rep.up = True
    assert store.put("kp", "6.0") == (2, 5), "a failed write's version is never reused"
    assert store.get("kp") == "6.0"


def test_eq_every_read_quorum_sees_the_write():
    replicas = cluster(down=(3, 4))
    store = QuorumStore(replicas, w=3, r=3)
    store.put("kp", "4.3")
    seen = 0
    for group in combinations(range(5), 3):
        for i, rep in enumerate(replicas):
            rep.up = i in group
        assert store.get("kp") == "4.3", group
        seen += 1
    assert seen == 10


def test_eq_read_quorum_rules():
    replicas = cluster(down=(2, 3, 4))
    store = QuorumStore(replicas, w=2, r=4)
    with pytest.raises(QuorumError):
        store.get("kp")
    replicas = cluster()
    store = QuorumStore(replicas, w=3, r=3)
    store.put("kp", "4.3")
    replicas[4].data["kp"] = Stamped(9, "rogue")
    assert store.get("kp") == "4.3", "read exactly the first r replicas that are up"
    replicas[0].up = False
    replicas[4].data["kp"] = Stamped(1, "4.3")
    replicas[1].data["kp"] = Stamped(9, "newer")
    assert store.get("kp") == "newer", "skip down replicas, then take the next ones"
    assert store.get("never") is None


def test_eq_versions_not_payloads():
    replicas = cluster(3)
    store = QuorumStore(replicas, w=2, r=2)
    replicas[0].data["kp"] = Stamped(2, "kp 9.9")
    replicas[1].data["kp"] = Stamped(3, "kp 10.0")
    assert store.get("kp") == "kp 10.0", "the higher version wins, whatever the strings say"
    replicas[1].data["kp"] = Stamped(2, "kp 10.0")
    with pytest.raises(ConflictError):
        store.get("kp")
    replicas[1].data["kp"] = Stamped(2, "kp 9.9")
    assert store.get("kp") == "kp 9.9", "same version, same value: no conflict"
    del replicas[0].data["kp"]
    assert store.get("kp") == "kp 9.9", "a replica without the key doesn't count against it"


class Model:
    def __init__(self, n, w, r):
        self.n, self.w, self.r = n, w, r
        self.data = [dict() for _ in range(n)]
        self.issued = {}

    def put(self, up, key, value):
        v = self.issued.get(key, 0) + 1
        self.issued[key] = v
        acks = 0
        for i in range(self.n):
            if up[i]:
                self.data[i][key] = (v, value)
                acks += 1
        return ("ok", (v, acks)) if acks >= self.w else ("quorum", None)

    def get(self, up, key):
        ans = [i for i in range(self.n) if up[i]][: self.r]
        if len(ans) < self.r:
            return ("quorum", None)
        found = [self.data[i][key] for i in ans if key in self.data[i]]
        if not found:
            return ("ok", None)
        top = max(v for v, _ in found)
        vals = {x for v, x in found if v == top}
        return ("conflict", None) if len(vals) > 1 else ("ok", vals.pop())


def test_eq_randomized():
    rng = random.Random(334)  # noqa: S311 (test data)
    for trial in range(200):
        n = rng.randint(1, 6)
        w = rng.randint(1, n)
        r = rng.randint(n - w + 1, n)
        replicas = cluster(n)
        store, model = QuorumStore(replicas, w=w, r=r), Model(n, w, r)
        for step in range(30):
            if rng.random() < 0.3:
                replicas[rng.randrange(n)].up ^= True
            up = [rep.up for rep in replicas]
            key = rng.choice("ab")
            if rng.random() < 0.15:
                i = rng.randrange(n)
                stamped = Stamped(rng.randint(1, 4), rng.choice(["x", "y"]))
                replicas[i].data[key] = stamped
                model.data[i][key] = (stamped.version, stamped.value)
                continue
            if rng.random() < 0.5:
                value = f"v{step}"
                expected = model.put(up, key, value)
                try:
                    got = ("ok", store.put(key, value))
                except QuorumError:
                    got = ("quorum", None)
            else:
                expected = model.get(up, key)
                try:
                    got = ("ok", store.get(key))
                except QuorumError:
                    got = ("quorum", None)
                except ConflictError:
                    got = ("conflict", None)
            assert got == expected, (trial, step, n, w, r)
            assert [
                {k: (s.version, s.value) for k, s in rep.data.items()} for rep in replicas
            ] == model.data
