"""Grading tests for challenge-descriptors. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import math
from decimal import Decimal

import pytest
from solution import Bounded, Receiver


def test_ds_valid_values_stored_as_floats():
    receiver = Receiver(14, -3.5)
    assert receiver.frequency_mhz == 14.0 and type(receiver.frequency_mhz) is float
    assert receiver.gain_db == -3.5
    receiver.gain_db = 12
    assert receiver.gain_db == 12.0 and type(receiver.gain_db) is float


def test_ds_rejects_wrong_types():
    for bad in [True, False, "14", None, Decimal("14"), [14]]:
        with pytest.raises(TypeError):
            Receiver(bad, 0.0)
        receiver = Receiver(14.0, 0.0)
        with pytest.raises(TypeError):
            receiver.gain_db = bad


def test_ds_rejects_non_finite():
    for bad in [math.nan, math.inf, -math.inf]:
        receiver = Receiver(14.0, 0.0)
        with pytest.raises(ValueError):
            receiver.frequency_mhz = bad


def test_ds_bounds_are_inclusive_and_named():
    Receiver(0.1, -20.0)
    Receiver(30.0, 60.0)
    with pytest.raises(ValueError, match="frequency_mhz"):
        Receiver(30.01, 0.0)
    with pytest.raises(ValueError, match="gain_db"):
        Receiver(14.0, -20.5)


def test_ds_later_assignments_are_validated():
    receiver = Receiver(14.0, 2.5)
    for bad, error in [
        (61, ValueError),
        (math.nan, ValueError),
        ("loud", TypeError),
        (True, TypeError),
    ]:
        with pytest.raises(error):
            receiver.gain_db = bad
        assert receiver.gain_db == 2.5, "a rejected assignment keeps the previous value"
    assert receiver.frequency_mhz == 14.0


def test_ds_each_instance_has_its_own_value():
    first = Receiver(14.0, 1.0)
    second = Receiver(7.0, 2.0)
    first.gain_db = 30
    assert (first.frequency_mhz, first.gain_db) == (14.0, 30.0)
    assert (second.frequency_mhz, second.gain_db) == (7.0, 2.0), (
        "values live on the instance, not the descriptor"
    )


def test_ds_descriptor_protocol():
    field = Receiver.__dict__["gain_db"]
    assert Receiver.gain_db is field, "on the class, the attribute is the descriptor itself"
    assert isinstance(field, Bounded)
    assert hasattr(type(field), "__set__"), (
        "a data descriptor, so it outranks the instance dictionary"
    )
    blank = Receiver.__new__(Receiver)
    with pytest.raises(AttributeError):
        _ = blank.gain_db
    assert not hasattr(blank, "frequency_mhz")


def test_ds_reusable_on_another_class():
    class Antenna:
        length_m = Bounded(minimum=0.5)
        tilt_deg = Bounded(minimum=-90, maximum=90)

        def __init__(self, length_m, tilt_deg):
            self.length_m = length_m
            self.tilt_deg = tilt_deg

    antenna = Antenna(1e6, 90)
    assert (antenna.length_m, antenna.tilt_deg) == (1e6, 90.0), "None means no upper limit"
    with pytest.raises(ValueError, match="length_m"):
        antenna.length_m = 0.1
    with pytest.raises(ValueError, match="tilt_deg"):
        Antenna(2.0, -91)
    assert Receiver(14.0, 1.0).gain_db == 1.0, "one class's fields don't leak into another's"
