"""Grading tests for challenge-single-dispatch. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import math
from decimal import Decimal

import pytest
from solution import normalize, supported_types


class StationCode(str):
    pass


class Knots(float):
    pass


def test_sd_strings():
    assert normalize("  KX-7 \n") == "KX-7"
    assert normalize("") == ""
    assert normalize(StationCode("  KX-9 ")) == "KX-9", "a str subclass uses the str implementation"


def test_sd_numbers():
    result = normalize(7)
    assert result == 7.0 and type(result) is float, "int becomes float"
    assert normalize(-14.074123) == -14.07
    result = normalize(Decimal("12.345"))
    assert type(result) is float and math.isclose(result, 12.35, abs_tol=0.006)
    assert normalize(Knots(3.14159)) == 3.14, "a float subclass uses the float implementation"


def test_sd_bool_is_not_an_int():
    with pytest.raises(TypeError):
        normalize(True)
    with pytest.raises(TypeError):
        normalize(False)
    assert normalize.dispatch(bool) is not normalize.dispatch(int), (
        "bool has its own implementation instead of inheriting int's"
    )


def test_sd_non_finite_rejected():
    for bad in [float("nan"), float("inf"), -math.inf, Decimal("NaN"), Decimal("Infinity")]:
        with pytest.raises(ValueError):
            normalize(bad)


def test_sd_none_and_sequences():
    assert normalize(None) is None
    assert normalize([" a ", 1, None]) == ["a", 1.0, None]
    assert normalize((2.5, ("  b",))) == [2.5, ["b"]], "a tuple becomes a list, nested ones too"
    with pytest.raises(TypeError):
        normalize([1, True])  # items follow the same rules


def test_sd_unsupported_types_fail_loudly():
    for bad in [b"KX-7", {"signal": 1}, {1, 2}, object(), 3 + 4j]:
        with pytest.raises(TypeError) as caught:
            normalize(bad)
        assert type(bad).__name__ in str(caught.value), "the error names the type it can't handle"


def test_sd_registry_is_inspectable():
    expected = {str, bool, int, float, Decimal, type(None), list, tuple}
    assert supported_types() == expected
    assert normalize.dispatch(StationCode) is normalize.dispatch(str)
    assert normalize.dispatch(bytes) is normalize.registry[object], (
        "bytes falls back to the base function"
    )

    class Fathoms:
        pass

    normalize.register(Fathoms, lambda value: "fathoms")
    assert normalize(Fathoms()) == "fathoms"
    assert supported_types() == expected | {Fathoms}, "read from the registry, not a fixed list"
