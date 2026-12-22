"""Grading tests for challenge-dataclasses-and-value-objects. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import dataclasses

import pytest
from solution import ObservationRecord, SignalReading, apply_correction, with_signal


def reading(**changes):
    values = {"frequency_mhz": 14.074, "signal_db": -12.5, "receiver": "KK7QEA"}
    values.update(changes)
    return SignalReading(**values)


def test_dc_value_equality():
    a, b = reading(), reading()
    assert a == b and a is not b, "equal by value, distinct objects"
    assert hash(a) == hash(b) and len({a, b}) == 1, "usable in sets and as dict keys"
    assert a != reading(signal_db=-3.0)
    assert repr(a).startswith("SignalReading(")


def test_dc_frozen_and_slotted():
    a = reading()
    with pytest.raises(dataclasses.FrozenInstanceError):
        a.signal_db = -3.0
    assert not hasattr(a, "__dict__"), "slots=True: no per-instance __dict__"
    assert [f.name for f in dataclasses.fields(SignalReading)] == [
        "frequency_mhz",
        "signal_db",
        "receiver",
        "tags",
    ]


def test_dc_invariants():
    bad = [
        {"frequency_mhz": 0},
        {"frequency_mhz": -14.0},
        {"frequency_mhz": "fast"},
        {"frequency_mhz": True},
        {"signal_db": 60},
        {"signal_db": -250},
        {"signal_db": None},
        {"receiver": ""},
        {"receiver": "   "},
        {"receiver": 42},
        {"tags": "night"},
    ]
    accepted = []
    for changes in bad:
        try:
            reading(**changes)
        except ValueError:
            continue
        accepted.append(changes)
    assert accepted == [], f"these invalid readings were created: {accepted}"
    assert reading(signal_db=-200).signal_db == -200.0 and reading(signal_db=50).signal_db == 50.0


def test_dc_normalizes():
    a = reading(frequency_mhz=14, signal_db=-12, receiver="  kk7qea ", tags=["night", "ft8"])
    assert (a.frequency_mhz, a.signal_db) == (14.0, -12.0)
    assert type(a.frequency_mhz) is float and type(a.signal_db) is float
    assert a.receiver == "KK7QEA"
    assert a.tags == ("night", "ft8")
    assert a == reading(frequency_mhz=14.0, signal_db=-12.0, tags=("night", "ft8"))


def test_dc_tags_cannot_change():
    source = ["night"]
    a = reading(tags=source)
    source.append("added later")
    assert a.tags == ("night",), "the reading does not share the caller's list"
    assert isinstance(a.tags, tuple)
    hash(a)  # a list field would make this raise TypeError


def test_dc_replace_validates():
    a = reading(tags=("night",))
    b = with_signal(a, -3.0)
    assert b is not a and a.signal_db == -12.5, "the original is unchanged"
    assert b == reading(signal_db=-3.0, tags=("night",))
    with pytest.raises(ValueError):
        with_signal(a, 99)


def test_dc_entity_identity():
    first = ObservationRecord(42, reading())
    same = ObservationRecord(42, reading(signal_db=-3.0), version=5)
    other = ObservationRecord(43, reading())
    assert first == same, "the same record, at different versions"
    assert first != other, "different records, even with equal readings"
    assert hash(first) == hash(same) and len({first, same, other}) == 2


def test_dc_corrections_and_history():
    one, two = ObservationRecord(1, reading()), ObservationRecord(2, reading())
    assert one.history == [] and one.history is not two.history, "each record gets its own list"
    apply_correction(one, -9.0)
    assert one.version == 2 and one.reading.signal_db == -9.0
    assert one.history == [reading()] and two.history == []
    apply_correction(one, -8.0)
    assert one.version == 3 and [r.signal_db for r in one.history] == [-12.5, -9.0]
    before = (one.version, one.reading, list(one.history))
    with pytest.raises(ValueError):
        apply_correction(one, 999)
    assert (one.version, one.reading, one.history) == before, (
        "a rejected correction changes nothing"
    )
