"""Grading tests for challenge-dispatch-manifest. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import pytest
from solution import InvalidEntry, parse_entry, total_eta, unassigned


def good(**changes):
    raw = {"manifest_id": "M-1", "crates": 4, "carrier": "Wells"}
    raw.update(changes)
    return raw


def rejects(raw, field):
    with pytest.raises(InvalidEntry) as caught:
        parse_entry(raw)
    assert caught.value.field == field, f"field should be {field!r}"


def test_dm_valid():
    assert parse_entry(good()) == {"manifest_id": "M-1", "crates": 4, "carrier": "Wells"}
    assert parse_entry(good(carrier=None))["carrier"] is None
    assert parse_entry(good(crates=0, eta_minutes=0))["eta_minutes"] == 0


def test_dm_absent_stays_absent():
    entry = parse_entry(good())
    assert "eta_minutes" not in entry, "don't invent a value for an absent key"


def test_dm_missing_and_unknown():
    for key in ("manifest_id", "crates", "carrier"):
        raw = good()
        del raw[key]
        rejects(raw, key)
    rejects(good(weight=3), "weight")
    for bad in (None, [], "M-1", 3):
        rejects(bad, None)


def test_dm_null_is_not_absent():
    rejects(good(eta_minutes=None), "eta_minutes")
    raw = good()
    del raw["carrier"]
    rejects(raw, "carrier")  # a nullable key is still required


def test_dm_types():
    rejects(good(manifest_id=""), "manifest_id")
    rejects(good(manifest_id=7), "manifest_id")
    for bad in (-1, 1.0, "4", True):
        rejects(good(crates=bad), "crates")
        rejects(good(eta_minutes=bad), "eta_minutes")
    rejects(good(carrier=5), "carrier")


def test_dm_copy():
    raw = good(eta_minutes=10)
    entry = parse_entry(raw)
    entry["crates"] = 99
    assert raw["crates"] == 4 and entry is not raw


def test_dm_summaries():
    entries = [
        parse_entry(good(eta_minutes=10)),
        parse_entry(good(manifest_id="M-2", carrier=None)),
        parse_entry(good(manifest_id="M-3", eta_minutes=0, carrier=None)),
    ]
    assert total_eta(entries) == 10
    assert total_eta(entries[1:2]) is None, "no ETAs at all is None, not 0"
    assert total_eta(entries[2:]) == 0, "a zero ETA is still an ETA"
    assert total_eta([]) is None
    assert unassigned(entries) == ["M-2", "M-3"]
    blank = parse_entry(good(manifest_id="M-4", carrier=""))
    assert unassigned([blank]) == [], "only None means unassigned"
