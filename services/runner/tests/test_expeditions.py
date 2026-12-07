"""Expedition definitions (ADR 0005, #175): validation, cumulative stages, versioning."""

import dataclasses

import pytest

from faultline_runner.expeditions import (
    EXPEDITIONS,
    MAX_EDITABLE_FILES,
    MAX_FILE_BYTES,
    ExpeditionFile,
    ExpeditionTest,
    Stage,
    validate,
)
from faultline_runner.expeditions.land_office import LAND_OFFICE

# One fingerprint per released version, over everything the browser sees.
# Changed content needs a new version and a new entry here; never edit an entry
# once that version has shipped. Version 1 is unreleased until #181 signs it off.
FINGERPRINTS = {
    ("expedition-land-office", 1): "1c173820d65c",
}


def with_stage(**changes):
    stage = dataclasses.replace(LAND_OFFICE.stages[0], **changes)
    return dataclasses.replace(LAND_OFFICE, stages=(stage, *LAND_OFFICE.stages[1:]))


def test_every_shipped_expedition_is_valid():
    assert EXPEDITIONS
    for expedition in EXPEDITIONS.values():
        assert validate(expedition) == []


def test_content_changes_need_a_new_version():
    for expedition in EXPEDITIONS.values():
        key = (expedition.id, expedition.version)
        assert key in FINGERPRINTS, f"record the fingerprint for {key}"
        assert expedition.manifest()["fingerprint"][:12] == FINGERPRINTS[key], (
            f"{expedition.id} changed: bump its version, or update an unreleased version's entry"
        )


def test_verifying_a_stage_runs_every_earlier_stages_tests():
    first = [t.test_id for _, t in LAND_OFFICE.tests_through("stage-1-office")]
    last = LAND_OFFICE.tests_through("stage-4-fire")
    assert [t.test_id for _, t in last][: len(first)] == first
    assert {stage for stage, _ in last} == {s.id for s in LAND_OFFICE.stages}
    with pytest.raises(KeyError):
        LAND_OFFICE.tests_through("stage-9")


def test_files_carry_forward_and_only_editable_ones_are_editable():
    assert LAND_OFFICE.editable_paths("stage-1-office") == {"app/main.py", "app/models.py"}
    assert "app/db.py" in LAND_OFFICE.files_through("stage-2-ledger")
    assert "app/db.py" not in LAND_OFFICE.editable_paths("stage-4-fire")
    assert "app/main.py" in LAND_OFFICE.editable_paths("stage-4-fire")


def test_the_manifest_never_contains_test_code():
    manifest = LAND_OFFICE.manifest()
    paths = [f["path"] for stage in manifest["stages"] for f in stage["files"]]
    assert all(path.startswith("app/") for path in paths)
    assert "def test_" not in str(manifest)


@pytest.mark.parametrize(
    ("path", "ok"),
    [
        ("app/store.py", True),
        ("app/__init__.py", True),
        ("schema.sql", True),
        ("../etc/passwd.py", False),
        ("/app/store.py", False),
        ("app//store.py", False),
        ("app/./store.py", False),
        ("App/Store.py", False),
        ("app/store.sh", False),
        ("app/store", False),
        ("app\\store.py", False),
    ],
)
def test_paths_must_be_safe_and_relative(path, ok):
    bad = with_stage(files=(ExpeditionFile(path, True, "x = 1\n"),))
    assert (not any("safe relative path" in p for p in validate(bad))) == ok


@pytest.mark.parametrize(
    ("changes", "problem"),
    [
        ({"id": "stage-2-ledger"}, "appears twice"),
        ({"id": "Stage One"}, "not a safe id"),
        ({"tests": ()}, "has no tests"),
        ({"tests": (ExpeditionTest("only_hidden", "hidden"),)}, "has no public test"),
        ({"tests": (ExpeditionTest("ledger_keeps_claims", "public"),)}, "appears twice"),
        ({"tests": (ExpeditionTest("Bad-Id", "public"),)}, "not a safe id"),
        ({"files": (ExpeditionFile("app/db.py", True, ""),)}, "already introduced"),
        ({"files": (ExpeditionFile("app/big.py", True, "x" * (MAX_FILE_BYTES + 1)),)}, "is over"),
    ],
)
def test_invalid_definitions_are_refused(changes, problem):
    assert any(problem in p for p in validate(with_stage(**changes)))


def test_workspace_caps():
    many = tuple(ExpeditionFile(f"app/m{i}.py", True, "") for i in range(MAX_EDITABLE_FILES + 1))
    assert any("editable files" in p for p in validate(with_stage(files=many)))
    big = tuple(ExpeditionFile(f"app/b{i}.py", True, "x" * 60_000) for i in range(4))
    assert any("the workspace starts at" in p for p in validate(with_stage(files=big)))


def test_an_empty_expedition_is_refused():
    assert "an expedition needs at least one stage" in validate(
        dataclasses.replace(LAND_OFFICE, stages=())
    )


def test_stage_lookup():
    assert LAND_OFFICE.stage_index("stage-3-rush") == 2
    assert LAND_OFFICE.stage_index("nope") is None
    assert isinstance(LAND_OFFICE.stages[2], Stage)
