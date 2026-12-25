"""Grading tests for challenge-recover-the-replicas. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random

import pytest
from solution import Cluster, QuorumError, Record, RecoveryReport


def data(cluster, name):
    return dict(cluster.replicas[name].data)


def test_rr_healthy():
    cluster = Cluster(["a", "b", "c"], w=2)
    assert cluster.write("obs-17", "kp 4.3") == (1, 3)
    assert cluster.write("obs-17", "kp 5.0") == (2, 3)
    assert cluster.write("obs-18", "kp 2.0") == (1, 3)
    assert cluster.converged()
    report = cluster.anti_entropy()
    assert isinstance(report, RecoveryReport)
    assert (report.missing, report.stale, report.conflicts, report.repairs) == (0, 0, [], 0)
    assert [cluster.read(n, "obs-17") for n in "abc"] == ["kp 5.0"] * 3


def test_rr_outage():
    cluster = Cluster(["a", "b", "c"], w=2)
    cluster.write("obs-17", "kp 4.3")
    cluster.fail("c")
    assert cluster.write("obs-17", "kp 5.0") == (2, 2)
    assert cluster.write("obs-19", "new") == (1, 2)
    assert not cluster.converged()
    with pytest.raises(QuorumError):
        cluster.read("c", "obs-17")
    assert data(cluster, "c") == {"obs-17": Record(1, "kp 4.3")}


def test_rr_insufficient_replicas():
    cluster = Cluster(["a", "b", "c"], w=2)
    cluster.write("obs-17", "kp 4.3")
    cluster.fail("b")
    cluster.fail("c")
    with pytest.raises(QuorumError):
        cluster.write("obs-17", "kp 5.0")
    with pytest.raises(QuorumError):
        cluster.delete("obs-17")
    assert data(cluster, "a") == {"obs-17": Record(1, "kp 4.3")}, "a refused write applies nothing"
    cluster.recover("b")
    assert cluster.write("obs-17", "kp 5.0") == (2, 2), "and uses no version"


def test_rr_reconnect_and_repair():
    cluster = Cluster(["a", "b", "c"], w=2)
    cluster.write("obs-17", "kp 4.3")
    cluster.fail("c")
    cluster.write("obs-17", "kp 5.0")
    cluster.write("obs-19", "new")
    cluster.recover("c")
    assert cluster.read("c", "obs-17") == "kp 4.3", "recovery alone repairs nothing"
    assert cluster.read("c", "obs-19") is None
    report = cluster.anti_entropy()
    assert (report.stale, report.missing, report.conflicts) == (1, 1, [])
    assert cluster.read("c", "obs-17") == "kp 5.0" and cluster.read("c", "obs-19") == "new"
    assert cluster.converged()
    again = cluster.anti_entropy()
    assert again.repairs == 0, "a second pass changes nothing"


def test_rr_repeated_cycles():
    cluster = Cluster(["a", "b", "c", "d"], w=3)
    for round_, victim in enumerate(["a", "b", "c", "d", "a"]):
        cluster.fail(victim)
        cluster.write("obs-1", f"round {round_}")
        cluster.write(f"obs-new-{round_}", "x")
        cluster.recover(victim)
        assert not cluster.converged()
        report = cluster.anti_entropy()
        assert (report.stale, report.missing) == ((1, 1) if round_ else (0, 2)), (
            "stale only after the first round"
        )
        assert cluster.converged()
    assert all(cluster.read(n, "obs-1") == "round 4" for n in "abcd")
    assert cluster.replicas["a"].data["obs-1"].version == 5


def test_rr_conflicts():
    cluster = Cluster(["a", "b", "c"], w=2)
    cluster.write("obs-9", "kp 1.0")
    cluster.force("a", "obs-9", Record(2, "kp 2.0"))
    cluster.force("b", "obs-9", Record(2, "kp 6.0"))
    cluster.force("a", "obs-95", Record(1, "kp 3.0"))  # sorts after obs-9
    report = cluster.anti_entropy()
    assert report.conflicts == ["obs-9"]
    assert data(cluster, "a")["obs-9"] == Record(2, "kp 2.0"), (
        "a conflict is never settled by value"
    )
    assert data(cluster, "b")["obs-9"] == Record(2, "kp 6.0")
    assert data(cluster, "c")["obs-9"] == Record(1, "kp 1.0")
    assert report.missing == 2, "the rest of the repair still happens"
    assert not cluster.converged()
    assert cluster.write("obs-9", "kp 4.4") == (3, 3), "a resolving write gets a higher version"
    assert cluster.anti_entropy().conflicts == []
    assert cluster.converged()
    cluster.force("c", "obs-11", Record(1, None))
    cluster.force("a", "obs-11", Record(1, "x"))
    assert cluster.anti_entropy().conflicts == ["obs-11"], (
        "a tombstone and a value can conflict too"
    )


def test_rr_tombstones():
    cluster = Cluster(["a", "b", "c"], w=2)
    cluster.write("obs-17", "kp 4.3")
    cluster.fail("c")
    assert cluster.delete("obs-17") == (2, 2)
    assert cluster.read("a", "obs-17") is None
    cluster.recover("c")
    assert cluster.read("c", "obs-17") == "kp 4.3"
    report = cluster.anti_entropy()
    assert (report.stale, report.missing) == (1, 0)
    assert cluster.read("c", "obs-17") is None, "the deletion is repaired, not undone"
    assert data(cluster, "c")["obs-17"] == Record(2, None)
    assert cluster.converged()
    assert cluster.write("obs-17", "back") == (3, 3)


def test_rr_down_replicas_untouched():
    cluster = Cluster(["a", "b", "c"], w=1)
    cluster.write("k", "v1")
    cluster.fail("c")
    cluster.fail("b")
    cluster.write("k", "v2")
    cluster.recover("b")
    report = cluster.anti_entropy()
    assert (report.stale, report.missing) == (1, 0), "only replicas that are up are repaired"
    assert data(cluster, "c") == {"k": Record(1, "v1")}
    assert not cluster.converged(), "a down replica means not converged"
    cluster.recover("c")
    cluster.anti_entropy()
    assert cluster.converged()
    with pytest.raises(ValueError):
        cluster.fail("z")
    with pytest.raises(ValueError):
        cluster.recover("z")
    with pytest.raises(ValueError):
        cluster.read("z", "k")


def test_rr_validation():
    for names, w in (
        ([], 1),
        (["a", "a"], 1),
        (["a", ""], 1),
        (["a", "b"], 0),
        (["a", "b"], 3),
        (["a", "b"], True),
        (["a", "b"], 1.0),
    ):
        with pytest.raises(ValueError):
            Cluster(names, w=w)
    Cluster(["a"], w=1)


def test_rr_randomized():
    rng = random.Random(3240)  # noqa: S311 (test data)
    for _ in range(150):
        names = ["a", "b", "c", "d"][: rng.randint(2, 4)]
        w = rng.randint(1, len(names))
        cluster = Cluster(names, w=w)
        model = {n: {} for n in names}
        up = set(names)
        versions = {}
        for _ in range(rng.randint(5, 25)):
            roll = rng.random()
            name = rng.choice(names)
            key = rng.choice(["k1", "k2", "k3"])
            if roll < 0.15:
                cluster.fail(name)
                up.discard(name)
            elif roll < 0.3:
                cluster.recover(name)
                up.add(name)
            elif roll < 0.75:
                value = rng.choice(["x", "y", None])
                if len(up) < w:
                    with pytest.raises(QuorumError):
                        cluster.delete(key) if value is None else cluster.write(key, value)
                    continue
                result = cluster.delete(key) if value is None else cluster.write(key, value)
                versions[key] = versions.get(key, 0) + 1
                assert result == (versions[key], len(up))
                for n in up:
                    model[n][key] = Record(versions[key], value)
            else:
                report = cluster.anti_entropy()
                missing = stale = 0
                for k in sorted({k for n in up for k in model[n]}):
                    newest = max(model[n][k].version for n in up if k in model[n])
                    winner = next(
                        model[n][k] for n in up if k in model[n] and model[n][k].version == newest
                    )
                    for n in up:
                        if model[n].get(k) != winner:
                            missing += k not in model[n]
                            stale += k in model[n]
                            model[n][k] = winner
                assert (report.missing, report.stale, report.conflicts) == (missing, stale, [])
            for n in names:
                assert cluster.replicas[n].data == model[n]
        assert cluster.converged() == (
            up == set(names) and all(model[n] == model[names[0]] for n in names)
        )
