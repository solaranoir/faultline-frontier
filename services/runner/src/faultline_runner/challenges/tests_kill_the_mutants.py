"""Grading tests for challenge-kill-the-mutants. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import pytest
from solution import Report, SuiteError, apply, mutants, run

FREQUENCY = "def is_valid_frequency(frequency):\n    return frequency > 0\n"

BAND = """def in_band(khz, low=14000, high=14350):
    return low <= khz < high
"""

FEE = """def fee(amount, member):
    total = amount + 2
    if member and amount > 100:
        total = total - 5
    return total
"""


def summary(source):
    return [(m.operator, m.line, m.original, m.replacement) for m in mutants(source)]


def call(source, mutant, name, *args):
    namespace = {}
    exec(apply(source, mutant), namespace)  # noqa: S102
    return namespace[name](*args)


def weak(fn):
    assert fn(14.074) is True
    assert fn(-1.0) is False


def strong(fn):
    weak(fn)
    assert fn(0) is False


def test_km_comparison():
    assert summary(FREQUENCY) == [("comparison", 2, ">", ">="), ("constant", 2, "0", "1")]
    found = summary(BAND)
    assert found[:2] == [("constant", 1, "14000", "14001"), ("constant", 1, "14350", "14351")]
    assert found[2:] == [("comparison", 2, "<=", "<"), ("comparison", 2, "<", "<=")]
    assert summary("x = a == b != c") == [
        ("comparison", 1, "==", "!="),
        ("comparison", 1, "!=", "=="),
    ]
    assert summary("x = a is b") == []


def test_km_operators():
    assert summary(FEE) == [
        ("arithmetic", 2, "+", "-"),
        ("constant", 2, "2", "3"),
        ("boolean", 3, "and", "or"),
        ("comparison", 3, ">", ">="),
        ("constant", 3, "100", "101"),
        ("arithmetic", 4, "-", "+"),
        ("constant", 4, "5", "6"),
    ]
    assert summary("x = True\ny = 'text'\nz = 1.5\nw = None") == [("constant", 1, "True", "False")]
    assert [m.id for m in mutants(FEE)] == [f"m{i}" for i in range(1, 8)]
    assert all(m.col >= 0 for m in mutants(FEE))


def test_km_apply():
    found = mutants(FEE)
    results = [call(FEE, m, "fee", 200, True) for m in found]
    assert results == [193, 198, 197, 197, 197, 207, 196]
    assert call(FEE, found[2], "fee", 50, False) == 52  # 'or' with member False: 50 > 100 is False
    for mutant in found:
        changed = apply(FEE, mutant)
        assert changed != FEE.strip()
        assert sum(a != b for a, b in zip(changed.splitlines(), FEE.splitlines(), strict=True)) == 1
    assert FEE.startswith("def fee")  # the original text is untouched
    gte = mutants(FREQUENCY)[0]
    assert call(FREQUENCY, gte, "is_valid_frequency", 0) is True
    band = mutants(BAND)
    assert apply(BAND, band[2]).splitlines()[1].strip() == "return low < khz < high"
    assert call(BAND, band[2], "in_band", 14350) is False  # only the first operator changed
    assert call(BAND, band[3], "in_band", 14350) is True


def test_km_kill_and_survive():
    report = run(FREQUENCY, "is_valid_frequency", weak)
    assert report.killed == [] and report.survived == ["m1", "m2"]
    report = run(FREQUENCY, "is_valid_frequency", strong)
    assert report.killed == ["m1"] and report.survived == ["m2"]

    def boundary_at_one(fn):
        strong(fn)
        assert fn(0.5) is True

    assert run(FREQUENCY, "is_valid_frequency", boundary_at_one).killed == ["m1", "m2"]
    only = [mutants(FREQUENCY)[1]]
    chosen = run(FREQUENCY, "is_valid_frequency", strong, only)
    assert chosen.survived == ["m2"] and chosen.killed == [] and chosen.total == 1


def test_km_errors_kill():
    source = "def per_slot(total):\n    return total // (total - 2)\n"

    def suite(fn):
        assert fn(6) == 1  # 6 // 4

    report = run(source, "per_slot", suite)
    found = {m.id: m for m in mutants(source)}
    assert [(found[i].original, found[i].replacement) for i in sorted(found)] == [
        ("-", "+"),
        ("2", "3"),
    ]
    assert report.killed == ["m1", "m2"] and report.survived == []

    def errors_only(fn):
        fn(3)  # no assertion at all: only a crash can kill

    report = run(source, "per_slot", errors_only)
    assert report.killed == ["m2"]  # 3 // (3 - 3) raises ZeroDivisionError
    assert report.survived == ["m1"]
    broken = "def is_valid_frequency(frequency):\n    return frequency >= 0\n"
    with pytest.raises(SuiteError):
        run(broken, "is_valid_frequency", strong)
    with pytest.raises(SuiteError):
        run(source, "per_slot", lambda fn: fn(2))  # the suite crashes on the original


def test_km_score():
    assert Report(killed=["m1", "m3"], survived=["m2", "m4"]).score() == 0.5
    report = Report(killed=["m1", "m3", "m5"], survived=["m2"])
    assert report.score() == 0.75
    assert report.score(equivalent={"m2"}) == 1.0
    with pytest.raises(ValueError):
        report.score(equivalent={"m1"})  # a killed mutant isn't equivalent
    with pytest.raises(ValueError):
        report.score(equivalent={"m9"})
    assert Report(killed=[], survived=["m1"]).score(equivalent=["m1"]) is None
    assert Report(killed=[], survived=[]).score() is None
    assert report.total == 4


def test_km_equivalent_example():
    source = """def clamp(x):
    if x > 10:
        return 10
    return x
"""

    def suite(fn):
        assert fn(5) == 5
        assert fn(20) == 10
        assert fn(11) == 10

    report = run(source, "clamp", suite)
    by_id = {m.id: m for m in mutants(source)}
    assert [(by_id[i].operator, by_id[i].replacement) for i in report.survived] == [
        ("comparison", ">=")
    ]
    assert report.score() == 2 / 3
    assert report.score(equivalent=report.survived) == 1.0  # x >= 10 returns 10 at 10 anyway


def test_km_validation():
    with pytest.raises(ValueError):
        run(FREQUENCY, "missing", strong)
    with pytest.raises(SyntaxError):
        mutants("def broken(:\n")
    assert mutants("") == []
    assert run("def f():\n    return None\n", "f", lambda fn: None).total == 0
