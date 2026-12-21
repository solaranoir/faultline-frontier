"""Grading tests for challenge-exception-groups. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Everything here is synchronous: exception groups do not need an event loop.
"""

import pytest
from solution import check_all, import_batch, leaves


def reading(value):
    """A record check: negative readings are invalid, strings are a bug."""
    if isinstance(value, str):
        raise TypeError(f"reading {value!r} is not a number")
    if value < 0:
        raise ValueError(f"reading {value} is negative")
    return value * 2


def test_eg_leaves_flatten_nested():
    a, b, c, d = ValueError("a"), KeyError("b"), ValueError("c"), OSError("d")
    group = ExceptionGroup(
        "outer", [a, ExceptionGroup("inner", [b, ExceptionGroup("deep", [c])]), d]
    )
    assert leaves(group) == [a, b, c, d]
    plain = RuntimeError("alone")
    assert leaves(plain) == [plain]


def test_eg_check_all_runs_every_item():
    calls = []

    def check(value):
        calls.append(value)
        return reading(value)

    assert check_all([1, 2, 3], check) == [2, 4, 6]
    calls.clear()
    with pytest.raises(ExceptionGroup) as caught:
        check_all([1, -2, 3, -4, 5], check)
    assert calls == [1, -2, 3, -4, 5], "every item is checked, even after a failure"
    assert [str(e) for e in caught.value.exceptions] == [
        "reading -2 is negative",
        "reading -4 is negative",
    ]
    assert "2 of 5" in caught.value.message


def test_eg_check_all_lets_base_exceptions_through():
    calls = []

    def check(value):
        calls.append(value)
        if value == 2:
            raise KeyboardInterrupt
        return reading(value)

    with pytest.raises(KeyboardInterrupt):
        check_all([-1, 2, 3], check)
    assert calls == [-1, 2], "a KeyboardInterrupt stops the batch at once"


def test_eg_import_batch_accepts_clean_batch():
    assert import_batch([1, 2, 3], reading) == ([2, 4, 6], [])
    assert import_batch([], reading) == ([], [])


def test_eg_import_batch_rejects_expected_failures():
    def check(value):
        if value == "pair":  # one record with two problems: a nested group
            raise ExceptionGroup(
                "record 3", [ValueError("missing station"), ValueError("missing time")]
            )
        return reading(value)

    results, reasons = import_batch([1, -2, "pair", -4], check)
    assert results == []
    assert reasons == [
        "reading -2 is negative",
        "missing station",
        "missing time",
        "reading -4 is negative",
    ]


def test_eg_unexpected_failures_propagate():
    with pytest.raises(ExceptionGroup) as caught:
        import_batch([1, -2, "x", -4, "y"], reading)
    found = leaves(caught.value)
    assert [type(e) for e in found] == [TypeError, TypeError], (
        "only the unexpected failures propagate"
    )
    assert [str(e) for e in found] == ["reading 'x' is not a number", "reading 'y' is not a number"]
