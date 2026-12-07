"""The flakiness gate for Frontier Expeditions (ADR 0005 §8 and §10, #179).

Real verifications in the project sandbox: the reference solution must pass with
every one of 25 seeds, every deliberately buggy variant must fail with every one,
and each verification must finish inside the time budget. Runs with the isolation
suite (`pytest -m docker`), under runc and runsc in CI.

Each stage joins GATED once its tests are written (6.5, #178 adds stages 2 to 4).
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
SEEDS = range(1, 26)
# ADR 0005 §10: a full verification of the final stage stays under 12 s under runsc.
BUDGET_SECONDS = 12.0

# (stage, reference directory, buggy variant directories)
GATED = [
    ("stage-1-office", "stage_1", ["stage_1_status_200", "stage_1_no_validation"]),
]


def files(directory: Path) -> dict[str, str]:
    return {p.relative_to(directory).as_posix(): p.read_text() for p in directory.rglob("*.py")}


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


@pytest.mark.parametrize(("stage", "reference", "buggy"), GATED, ids=[g[0] for g in GATED])
def test_the_reference_passes_with_every_seed(sandbox, stage, reference, buggy):
    durations = []
    for seed in SEEDS:
        graded, seconds = verify(sandbox, stage, files(REFERENCES / reference), seed)
        failing = [t.test_id for t in graded.tests if t.outcome != "passed"]
        assert graded.verdict == "accepted", f"seed {seed}: {graded.verdict} {failing}"
        durations.append(seconds)
    print(
        f"\n{stage} reference, {len(durations)} seeds: "
        f"max {max(durations):.2f}s, mean {sum(durations) / len(durations):.2f}s"
    )
    assert max(durations) < BUDGET_SECONDS


@pytest.mark.parametrize(
    ("stage", "variant"),
    [(stage, variant) for stage, _, buggy in GATED for variant in buggy],
    ids=lambda value: value,
)
def test_every_buggy_variant_fails_with_every_seed(sandbox, stage, variant):
    outcomes = set()
    for seed in SEEDS:
        graded, _ = verify(sandbox, stage, files(REFERENCES / "buggy" / variant), seed)
        assert graded.verdict != "accepted", f"{variant} passed with seed {seed}"
        # A platform failure would "fail" every variant and prove nothing.
        assert graded.verdict != "internal_error", f"{variant}: the sandbox failed (seed {seed})"
        outcomes.add(tuple((t.test_id, t.outcome) for t in graded.tests))
    # The same failure every time: nothing about the outcome depends on luck.
    assert len(outcomes) == 1, f"{variant} failed differently across seeds"
