"""Grading tests for challenge-service-contracts. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

from datetime import UTC, datetime

import pytest
from solution import ContractViolation, FieldSpec, breaking_changes, read_reading

CURRENT = {"timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3, "speed_km_s": 420}


def fields_of(payload):
    with pytest.raises(ContractViolation) as caught:
        read_reading(payload)
    assert isinstance(caught.value, ValueError)
    return [problem.split(":")[0] for problem in caught.value.problems]


def test_ct_reads_current_payload():
    reading = read_reading(CURRENT)
    assert reading.timestamp == datetime(2026, 10, 19, 12, tzinfo=UTC)
    assert reading.kp_index == 4.3 and isinstance(reading.kp_index, float)
    assert reading.speed_km_s == 420.0 and isinstance(reading.speed_km_s, float)
    offset = read_reading({**CURRENT, "timestamp": "2026-10-19T05:00:00-07:00"})
    assert offset.timestamp == reading.timestamp, "an offset is honored"


def test_ct_tolerates_additions():
    reading = read_reading({**CURRENT, "bz_nt": -3.1, "source": "DSCOVR"})
    assert reading.kp_index == 4.3, "unknown fields are ignored"
    no_speed = read_reading({"timestamp": CURRENT["timestamp"], "kp_index": 2})
    assert no_speed.speed_km_s is None and no_speed.kp_index == 2.0
    assert read_reading({**CURRENT, "speed_km_s": None}).speed_km_s is None


def test_ct_rejects_renamed_field():
    renamed = {"timestamp": CURRENT["timestamp"], "kp": 4.3, "speed_km_s": 420}
    assert fields_of(renamed) == ["kp_index"]


def test_ct_no_silent_coercion():
    assert fields_of({**CURRENT, "kp_index": "4.0"}) == ["kp_index"]
    assert fields_of({**CURRENT, "kp_index": True}) == ["kp_index"]
    assert fields_of({**CURRENT, "speed_km_s": "420"}) == ["speed_km_s"]
    assert fields_of({**CURRENT, "timestamp": 1_792_000_000}) == ["timestamp"]
    assert fields_of({**CURRENT, "timestamp": "2026-10-19T12:00:00"}) == ["timestamp"], "no offset"
    assert fields_of({**CURRENT, "timestamp": "yesterday"}) == ["timestamp"]


def test_ct_semantic_range():
    assert fields_of({**CURRENT, "kp_index": 9.5}) == ["kp_index"]
    assert fields_of({**CURRENT, "kp_index": -1}) == ["kp_index"]
    assert fields_of({**CURRENT, "speed_km_s": -5}) == ["speed_km_s"]
    assert read_reading({**CURRENT, "kp_index": 0}).kp_index == 0.0
    assert read_reading({**CURRENT, "kp_index": 9}).kp_index == 9.0


def test_ct_reports_every_problem():
    assert fields_of({"kp_index": "high", "speed_km_s": "fast"}) == [
        "timestamp",
        "kp_index",
        "speed_km_s",
    ]


OLD = {
    "timestamp": FieldSpec("timestamp", True),
    "kp_index": FieldSpec("number", True),
    "speed_km_s": FieldSpec("number", False, "km/s"),
    "source": FieldSpec("string", False),
}
USED = ["timestamp", "kp_index", "speed_km_s"]


def test_ct_breaking_changes():
    assert breaking_changes(OLD, dict(OLD), USED) == []
    renamed = {**{k: v for k, v in OLD.items() if k != "kp_index"}, "kp": FieldSpec("number", True)}
    assert breaking_changes(OLD, renamed, USED) == ["kp_index: removed"]
    retyped = {**OLD, "kp_index": FieldSpec("string", True)}
    assert breaking_changes(OLD, retyped, USED) == ["kp_index: type number -> string"]
    rescaled = {**OLD, "speed_km_s": FieldSpec("number", False, "m/s")}
    assert breaking_changes(OLD, rescaled, USED) == ["speed_km_s: unit km/s -> m/s"]
    loosened = {**OLD, "kp_index": FieldSpec("number", False)}
    assert breaking_changes(OLD, loosened, USED) == ["kp_index: no longer required"]
    many = {
        "timestamp": FieldSpec("string", False),
        "speed_km_s": FieldSpec("number", False, "km/s"),
    }
    assert breaking_changes(OLD, many, USED) == [
        "kp_index: removed",
        "timestamp: type timestamp -> string",
        "timestamp: no longer required",
    ]


def test_ct_unused_and_additive_changes_are_safe():
    grown = {
        **OLD,
        "bz_nt": FieldSpec("number", True, "nT"),  # a new required field
        "speed_km_s": FieldSpec("number", True, "km/s"),  # optional became required
    }
    assert breaking_changes(OLD, grown, USED) == []
    no_source = {k: v for k, v in OLD.items() if k != "source"}
    assert breaking_changes(OLD, no_source, USED) == [], "nobody reads source"
    relabelled = {**OLD, "source": FieldSpec("number", True, "id")}
    assert breaking_changes(OLD, relabelled, USED) == []
    assert breaking_changes(OLD, OLD, set(USED)) == [], "used may be any iterable"
