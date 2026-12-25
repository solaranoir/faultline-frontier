"""Grading tests for challenge-check-the-papers. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

from typing import Annotated

import pytest
from solution import BoundaryError, Doc, Length, Pattern, Range, call, describe, parse


def observations(
    limit: Annotated[int, Range(ge=1, le=100), Doc("Rows to return")] = 20,
    band: Annotated[str, Length(min=2, max=4), Pattern(r"\d+m")] = "20m",
):
    return {"limit": limit, "band": band}


def lookup(
    callsign: Annotated[str, Pattern(r"[A-Z0-9]{3,7}")],
    snr: Annotated[float, Range(ge=-30.0)],
    live: bool,
):
    return {"callsign": callsign, "snr": snr, "live": live}


def errors_of(func, raw):
    with pytest.raises(BoundaryError) as info:
        parse(func, raw)
    return info.value.errors


def test_te_conversion():
    assert parse(lookup, {"callsign": "W1AW", "snr": "-3.5", "live": "true"}) == {
        "callsign": "W1AW",
        "snr": -3.5,
        "live": True,
    }
    assert parse(lookup, {"callsign": "W1AW", "snr": "7", "live": "false"})["live"] is False
    assert parse(observations, {"limit": "+5"})["limit"] == 5
    for text in ("1.5", "", "ten", "1e3", " 3", "0x10"):
        assert errors_of(observations, {"limit": text}) == [
            {"loc": "limit", "type": "int_parsing", "input": text}
        ]
    for text in ("nan", "inf", "-inf", "x"):
        assert (
            errors_of(lookup, {"callsign": "W1AW", "snr": text, "live": "true"})[0]["type"]
            == "float_parsing"
        )
    for text in ("True", "1", "yes", ""):
        assert (
            errors_of(lookup, {"callsign": "W1AW", "snr": "0", "live": text})[0]["type"]
            == "bool_parsing"
        )


def test_te_boundaries():
    assert parse(observations, {"limit": "1"})["limit"] == 1
    assert parse(observations, {"limit": "100"})["limit"] == 100
    assert errors_of(observations, {"limit": "0"}) == [
        {"loc": "limit", "type": "greater_than_equal", "input": "0"}
    ]
    assert errors_of(observations, {"limit": "101"}) == [
        {"loc": "limit", "type": "less_than_equal", "input": "101"}
    ]
    assert parse(lookup, {"callsign": "W1AW", "snr": "-30", "live": "true"})["snr"] == -30.0
    assert (
        errors_of(lookup, {"callsign": "W1AW", "snr": "-30.5", "live": "true"})[0]["type"]
        == "greater_than_equal"
    )
    assert parse(observations, {"band": "10m"})["band"] == "10m"
    assert parse(observations, {"band": "160m"})["band"] == "160m"
    assert [e["type"] for e in errors_of(observations, {"band": "2"})] == [
        "too_short",
        "pattern_mismatch",
    ]
    assert [e["type"] for e in errors_of(observations, {"band": "1600m"})] == ["too_long"]
    assert [e["type"] for e in errors_of(observations, {"band": "20mm"})] == [
        "pattern_mismatch"
    ]  # fullmatch
    assert (
        errors_of(lookup, {"callsign": "w1aw", "snr": "0", "live": "true"})[0]["type"]
        == "pattern_mismatch"
    )


def test_te_defaults():
    assert parse(observations, {}) == {"limit": 20, "band": "20m"}

    def lenient(limit: Annotated[int, Range(ge=1)] = 0):
        return limit

    assert parse(lenient, {}) == {"limit": 0}  # a default is trusted, never validated
    assert errors_of(lenient, {"limit": "0"})[0]["type"] == "greater_than_equal"
    assert errors_of(lookup, {"snr": "1", "live": "true"}) == [
        {"loc": "callsign", "type": "missing", "input": None}
    ]


def test_te_errors_collected():
    found = errors_of(lookup, {"snr": "-40", "live": "maybe", "zone": "5", "debug": "1"})
    assert found == [
        {"loc": "callsign", "type": "missing", "input": None},
        {"loc": "snr", "type": "greater_than_equal", "input": "-40"},
        {"loc": "live", "type": "bool_parsing", "input": "maybe"},
        {"loc": "debug", "type": "extra_forbidden", "input": "1"},
        {"loc": "zone", "type": "extra_forbidden", "input": "5"},
    ]
    assert errors_of(observations, {"limit": "7", "extra": "x"}) == [
        {"loc": "extra", "type": "extra_forbidden", "input": "x"}
    ]


def test_te_metadata_consumers():
    class Unrelated:
        pass

    def tolerant(
        count: Annotated[int, Unrelated(), "free text", Range(le=5)],
        plain: int = 3,
        untyped="x",
        nested: Annotated[Annotated[int, Range(ge=0)], Range(le=9)] = 1,
    ):
        return count

    assert parse(tolerant, {"count": "5"}) == {"count": 5, "plain": 3, "untyped": "x", "nested": 1}
    assert errors_of(tolerant, {"count": "6"})[0]["type"] == "less_than_equal"
    assert parse(tolerant, {"count": "1", "plain": "-7", "untyped": "y"})["plain"] == -7
    assert errors_of(tolerant, {"count": "1", "plain": "a"})[0]["type"] == "int_parsing"
    assert parse(tolerant, {"count": "1", "nested": "9"})["nested"] == 9
    assert errors_of(tolerant, {"count": "1", "nested": "-1"})[0]["type"] == "greater_than_equal"
    assert errors_of(tolerant, {"count": "1", "nested": "10"})[0]["type"] == "less_than_equal"


def test_te_response():
    assert call(observations, {"limit": "100"}) == {
        "status": 200,
        "body": {"limit": 100, "band": "20m"},
    }
    assert call(observations, {"limit": "101"}) == {
        "status": 422,
        "body": {"detail": [{"loc": "limit", "type": "less_than_equal", "input": "101"}]},
    }
    calls = []

    def broken(n: int):
        calls.append(n)
        raise KeyError("a bug in the handler")

    with pytest.raises(KeyError):
        call(broken, {"n": "1"})  # a handler bug is not a 422
    assert call(broken, {"n": "x"})["status"] == 422
    assert calls == [1]


def test_te_describe():
    assert describe(observations) == [
        {
            "name": "limit",
            "type": "integer",
            "required": False,
            "default": 20,
            "minimum": 1,
            "maximum": 100,
            "description": "Rows to return",
        },
        {
            "name": "band",
            "type": "string",
            "required": False,
            "default": "20m",
            "minLength": 2,
            "maxLength": 4,
            "pattern": r"\d+m",
        },
    ]
    assert describe(lookup) == [
        {"name": "callsign", "type": "string", "required": True, "pattern": "[A-Z0-9]{3,7}"},
        {"name": "snr", "type": "number", "required": True, "minimum": -30.0},
        {"name": "live", "type": "boolean", "required": True},
    ]


def test_te_validation():
    with pytest.raises(ValueError):
        Range(ge=5, le=1)
    with pytest.raises(ValueError):
        Length(min=-1)
    with pytest.raises(ValueError):
        Length(min=3, max=2)
    Range(ge=1, le=1)
    Length(min=2, max=2)

    def listy(items: list[int]):
        return items

    with pytest.raises(TypeError):
        parse(listy, {})
    with pytest.raises(TypeError):
        describe(listy)
