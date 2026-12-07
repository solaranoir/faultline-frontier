"""The flakiness gate for Frontier Expeditions (ADR 0005 §8 and §10, #179, #178).

Real verifications in the project sandbox:
- the full reference (stage 4, which runs every stage's tests) passes with each
  of 25 seeds, inside the time budget; each earlier stage's reference with 5;
- each stage's starting point (the previous stage's reference plus the stage's new
  starter files) fails that stage's new tests, the same way every time;
- each deliberately buggy variant fails the same way with every seed: 25 seeds
  where the seed shapes a rush (stage 3), 5 elsewhere.

Runs with the isolation suite (`pytest -m docker`), under runc and runsc in CI.
"""

import asyncio
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from faultline_runner.expeditions import get_expedition
from faultline_runner.grading import grade
from faultline_runner.sandbox import ProjectRequest
from faultline_runner.sandbox_docker import DockerSandbox, DockerSandboxConfig

pytestmark = pytest.mark.docker

PROJECT_IMAGE = os.environ.get(
    "RUNNER_SANDBOX_PROJECT_IMAGE", "faultline-runner-sandbox-project:py3.12"
)
RUNTIME = os.environ.get("RUNNER_DOCKER_RUNTIME") or None
LAND = get_expedition("expedition-land-office")
REFERENCES = Path(__file__).parent / "reference_solutions" / "land_office"
ALL_SEEDS = range(1, 26)
FEW_SEEDS = range(1, 6)
# ADR 0005 §10: a full verification of the final stage stays under 12 s under runsc.
BUDGET_SECONDS = 12.0

# (stage, reference directory, seeds)
REFERENCE_RUNS = [
    ("stage-1-office", "stage_1", FEW_SEEDS),
    ("stage-2-ledger", "stage_2", FEW_SEEDS),
    ("stage-3-rush", "stage_3", FEW_SEEDS),
    ("stage-4-fire", "stage_4", ALL_SEEDS),
]

# (stage, workspace directory or None for the untouched starter, seeds, tests that must fail)
FAILING_RUNS = [
    # Each stage's starting point.
    ("stage-1-office", None, FEW_SEEDS, "all of stage 1"),
    ("stage-2-ledger", "stage_1", FEW_SEEDS, "all of stage 2"),
    ("stage-3-rush", "stage_2", ALL_SEEDS, "all of stage 3"),
    ("stage-4-fire", "stage_3", FEW_SEEDS, "all of stage 4"),
    # Deliberate mistakes.
    ("stage-1-office", "buggy/stage_1_status_200", FEW_SEEDS, "office_files_a_claim"),
    ("stage-1-office", "buggy/stage_1_no_validation", FEW_SEEDS, "office_rejects_a_bad_filing"),
    ("stage-2-ledger", "buggy/stage_2_no_unique", FEW_SEEDS, "ledger_one_owner_per_plot"),
    ("stage-2-ledger", "buggy/stage_2_retry_files_twice", FEW_SEEDS, "ledger_retry_is_idempotent"),
    ("stage-3-rush", "buggy/stage_3_unique_only", ALL_SEEDS, "rush_no_lost_or_double_claims"),
    (
        "stage-4-fire",
        "buggy/stage_4_new_reference",
        FEW_SEEDS,
        "fire_crash_after_fee fire_retry_after_crash fire_reconcile_is_idempotent",
    ),
    (
        "stage-4-fire",
        "buggy/stage_4_no_journal",
        FEW_SEEDS,
        "fire_crash_after_fee fire_reconcile_is_idempotent",
    ),
]


def files(directory: str | None) -> dict[str, str]:
    if directory is None:
        return {}
    root = REFERENCES / directory
    return {p.relative_to(root).as_posix(): p.read_text() for p in root.rglob("*.py")}


def expected_failures(stage: str, spec: str) -> set[str]:
    assert LAND is not None
    if spec.startswith("all of "):
        index = LAND.stage_index(stage)
        return {t.test_id for t in LAND.stages[index].tests}
    return set(spec.split())


@pytest.fixture(scope="module")
def sandbox() -> DockerSandbox:
    available = shutil.which("docker") is not None and (
        subprocess.run(
            ["docker", "image", "inspect", PROJECT_IMAGE], capture_output=True, check=False
        ).returncode
        == 0
    )
    if not available:
        if os.environ.get("RUNNER_REQUIRE_SANDBOX") == "1":
            pytest.fail(f"{PROJECT_IMAGE} not available")
        pytest.skip(f"{PROJECT_IMAGE} not available")
    return DockerSandbox(DockerSandboxConfig(project_image=PROJECT_IMAGE, runtime=RUNTIME))


def verify(sandbox: DockerSandbox, stage: str, workspace: dict[str, str], seed: int):
    assert LAND is not None
    request = ProjectRequest(LAND, stage, workspace, seed=seed)
    started = time.monotonic()
    graded = grade(request.as_challenge(), asyncio.run(sandbox.run(request)))
    return graded, time.monotonic() - started


@pytest.mark.parametrize(
    ("stage", "reference", "seeds"), REFERENCE_RUNS, ids=[r[0] for r in REFERENCE_RUNS]
)
def test_the_reference_passes_with_every_seed(sandbox, stage, reference, seeds):
    durations = []
    for seed in seeds:
        graded, seconds = verify(sandbox, stage, files(reference), seed)
        failing = [t.test_id for t in graded.tests if t.outcome != "passed"]
        assert graded.verdict == "accepted", f"seed {seed}: {graded.verdict} {failing}"
        durations.append(seconds)
    print(
        f"\n{stage} reference, {len(durations)} seeds: "
        f"max {max(durations):.2f}s, mean {sum(durations) / len(durations):.2f}s"
    )
    assert max(durations) < BUDGET_SECONDS


@pytest.mark.parametrize(
    ("stage", "workspace", "seeds", "must_fail"),
    FAILING_RUNS,
    ids=[f"{r[0]}:{r[1] or 'starter'}" for r in FAILING_RUNS],
)
def test_wrong_work_fails_the_same_way_with_every_seed(sandbox, stage, workspace, seeds, must_fail):
    expected = expected_failures(stage, must_fail)
    outcomes = set()
    for seed in seeds:
        graded, _ = verify(sandbox, stage, files(workspace), seed)
        # A platform failure would "fail" everything and prove nothing.
        assert graded.verdict == "rejected", f"{workspace}: {graded.verdict} (seed {seed})"
        failed = {t.test_id for t in graded.tests if t.outcome != "passed"}
        assert failed == expected, f"{workspace} with seed {seed}: failed {sorted(failed)}"
        outcomes.add(tuple(sorted((t.test_id, t.outcome) for t in graded.tests)))
    # The same outcome every time: nothing about it depends on luck.
    assert len(outcomes) == 1, f"{workspace} failed differently across seeds"
