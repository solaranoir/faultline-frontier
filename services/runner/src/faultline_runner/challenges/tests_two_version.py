"""Grading tests for challenge-two-version. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import copy
import random

import pytest
from solution import InvalidEvent, UnsupportedVersion, normalize_event, replay

V1 = {"version": 1, "id": "A-42", "name": "Ada"}
V2 = {"version": 2, "account_id": "A-42", "display_name": "Ada", "region": "west"}


def test_two_version_both_versions():
    assert normalize_event(V1) == {"account_id": "A-42", "display_name": "Ada", "region": None}
    assert normalize_event(V2) == {"account_id": "A-42", "display_name": "Ada", "region": "west"}
    legacy = {"id": "B-7", "name": "Grace"}
    assert normalize_event(legacy) == {"account_id": "B-7", "display_name": "Grace", "region": None}
    noisy = {**V2, "plan": "pro", "created_at": "2026-11-21"}
    assert set(normalize_event(noisy)) == {"account_id", "display_name", "region"}, (
        "ignore unknown fields; return exactly three keys"
    )
    fresh = [
        {"version": 1, "id": "A-42", "name": "Ada"},
        {"version": 2, "account_id": "A-42", "display_name": "Ada", "region": "west"},
        {"version": 2, "account_id": "A-42", "id": "A-42", "display_name": "Ada"},
        {"id": "B-7", "name": "Grace"},
    ]
    for payload in fresh:
        original = copy.deepcopy(payload)
        normalize_event(payload)
        assert payload == original, "do not modify the payload"


def test_two_version_unsupported_versions():
    for version in (3, 0, -1, "2", 2.0, True, None):
        with pytest.raises(UnsupportedVersion):
            normalize_event({**V2, "version": version})
    with pytest.raises(UnsupportedVersion):
        normalize_event({"version": 3, "id": "A-42", "name": "Ada"})


def test_two_version_missing_and_invalid_fields():
    assert normalize_event({k: v for k, v in V2.items() if k != "region"})["region"] is None
    assert normalize_event({**V2, "region": None})["region"] is None
    assert normalize_event({**V1, "region": "east"})["region"] is None, "v1 has no region"
    bad = [
        {"version": 1, "id": "A-42"},
        {"version": 2, "account_id": "A-42", "region": "west"},
        {"version": 2, "display_name": "Ada"},
        {**V1, "id": ""},
        {**V1, "id": 42},
        {**V2, "display_name": None},
        {**V2, "region": 7},
    ]
    for payload in bad:
        with pytest.raises(InvalidEvent):
            normalize_event(payload)
    assert not issubclass(InvalidEvent, UnsupportedVersion)


def test_two_version_conflicting_identifiers():
    both = {**V2, "id": "A-42", "name": "Ada"}
    assert normalize_event(both)["account_id"] == "A-42", "equal duplicates are fine"
    assert normalize_event({"version": 1, "account_id": "A-42", "name": "Ada"})["account_id"] == (
        "A-42"
    ), "either name works in either version"
    for payload in (
        {**V2, "id": "A-43"},
        {**V1, "account_id": "Z-1"},
        {**V2, "name": "Grace"},
        {**V1, "display_name": "Grace"},
    ):
        with pytest.raises(InvalidEvent):
            normalize_event(payload)


def test_two_version_replay():
    events = [
        {"version": 2, "account_id": "A-42", "display_name": "Ada", "region": "west"},
        {"version": 1, "id": "A-42", "name": "Ada L."},  # an old event replayed late
        {"version": 3, "account_id": "C-1", "display_name": "Cy"},
        {"id": "B-7", "name": "Grace"},
        {"version": 2, "account_id": "B-7", "display_name": "Grace", "region": "east"},
        {"version": 2, "account_id": "D-9", "id": "D-8", "display_name": "Dee"},
        {"version": 2, "account_id": "A-42", "display_name": "Ada", "region": None},
    ]
    accounts, rejected = replay(events)
    assert accounts == {
        "A-42": {"account_id": "A-42", "display_name": "Ada", "region": "west"},
        "B-7": {"account_id": "B-7", "display_name": "Grace", "region": "east"},
    }
    assert [i for i, _ in rejected] == [2, 5]
    assert isinstance(rejected[0][1], UnsupportedVersion)
    assert isinstance(rejected[1][1], InvalidEvent)
    assert replay([]) == ({}, [])


def model(payload):
    version = payload.get("version", 1)
    if type(version) is not int or version not in (1, 2):
        return "unsupported"
    out = {}
    for new, old in (("account_id", "id"), ("display_name", "name")):
        present = [payload[n] for n in (new, old) if n in payload]
        if not present or (len(present) == 2 and present[0] != present[1]):
            return "invalid"
        if not isinstance(present[0], str) or not present[0]:
            return "invalid"
        out[new] = present[0]
    region = payload.get("region") if version == 2 else None
    if region is not None and not isinstance(region, str):
        return "invalid"
    out["region"] = region
    return out


def test_two_version_randomized():
    rng = random.Random(21)  # noqa: S311 (test data)
    ids, names = ["A-1", "A-2", "B-3", "", 9], ["Ada", "Grace", "", None]
    history = []
    for _ in range(400):
        payload = {}
        if rng.random() < 0.9:
            payload["version"] = rng.choice([1, 1, 2, 2, 2, 3, "2", True])
        for new, old, pool in (("account_id", "id", ids), ("display_name", "name", names)):
            for key in rng.sample([new, old], rng.choice([0, 1, 1, 1, 2])):
                payload[key] = rng.choice(pool[:3]) if rng.random() < 0.8 else rng.choice(pool)
        if rng.random() < 0.7:
            payload["region"] = rng.choice(["west", "east", None, None, 5])
        if rng.random() < 0.3:
            payload["extra"] = "ignored"
        expected = model(payload)
        if expected == "unsupported":
            with pytest.raises(UnsupportedVersion):
                normalize_event(payload)
        elif expected == "invalid":
            with pytest.raises(InvalidEvent):
                normalize_event(payload)
        else:
            assert normalize_event(payload) == expected, payload
        history.append(payload)

    accounts, rejected = replay(history)
    expected_accounts, expected_rejected = {}, []
    for index, payload in enumerate(history):
        record = model(payload)
        if isinstance(record, str):
            expected_rejected.append(index)
            continue
        known = expected_accounts.get(record["account_id"])
        if known and record["region"] is None:
            record["region"] = known["region"]
        expected_accounts[record["account_id"]] = record
    assert accounts == expected_accounts
    assert [i for i, _ in rejected] == expected_rejected
