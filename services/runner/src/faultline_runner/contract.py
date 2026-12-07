"""Generates cross-language contract fixtures.

    uv run python -m faultline_runner.contract

writes services/runner/contract/*.json. The frontend validates the submission
fixtures with its zod schemas and checks challenges.json against its own
challenge content, so a drift on either side fails a test.
"""

import asyncio
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .challenges import CHALLENGES, get_challenge
from .expeditions import EXPEDITIONS, get_expedition
from .grading import grade
from .models import CompletedSubmission, Limits, PendingExpeditionRun, PendingSubmission, Problem
from .sandbox import FakeSandbox, ProjectRequest, SandboxRequest

CONTRACT_DIR = Path(__file__).resolve().parents[2] / "contract"
# The web app's copy of the expedition manifest, so its build needs nothing outside src/.
WEB_EXPEDITIONS = (
    Path(__file__).resolve().parents[4] / "src/content/expeditions/generated/expeditions.json"
)

_CREATED = datetime(2026, 12, 3, 18, 0, 0, tzinfo=UTC)
_COMPLETED = datetime(2026, 12, 3, 18, 0, 2, tzinfo=UTC)
_VERDICTS = (
    "accepted",
    "rejected",
    "syntax_error",
    "timeout",
    "memory_limit",
    "runtime_error",
    "internal_error",
)


def _dump(model: Any) -> dict[str, Any]:
    return json.loads(model.model_dump_json(by_alias=True, exclude_none=True))


def build_fixtures() -> dict[str, Any]:
    challenge = get_challenge("challenge-stale-marshal")
    if challenge is None:
        raise RuntimeError("fixture challenge missing")
    sandbox = FakeSandbox()

    submissions: dict[str, Any] = {
        "queued": _dump(
            PendingSubmission(
                submission_id="00000000-0000-4000-8000-000000000000",
                challenge_id=challenge.id,
                created_at=_CREATED,
                status="queued",
            )
        )
    }

    for index, verdict in enumerate(_VERDICTS, start=1):
        result = asyncio.run(sandbox.run(SandboxRequest(challenge, f"# fake-verdict: {verdict}\n")))
        graded = grade(challenge, result)
        submissions[verdict] = _dump(
            CompletedSubmission(
                submission_id=f"00000000-0000-4000-8000-{index:012d}",
                challenge_id=challenge.id,
                created_at=_CREATED,
                completed_at=_COMPLETED,
                verdict=graded.verdict,
                score=graded.score,
                points_earned=graded.points_earned,
                points_possible=graded.points_possible,
                tests=graded.tests,
                output=graded.output,
                message=graded.message,
                limits=Limits(
                    time_limit_seconds=challenge.time_limit_seconds,
                    memory_limit_mb=challenge.memory_limit_mb,
                ),
            )
        )

    problems = {
        "rate-limited": _dump(
            Problem(
                type="rate-limited",
                title="Too many submissions",
                status=429,
                retry_after_seconds=30,
            )
        ),
        "source-too-large": _dump(
            Problem(type="source-too-large", title="Source too large", status=413)
        ),
    }

    manifest = {
        challenge.id: {
            "pythonVersion": challenge.python_version,
            "timeLimitSeconds": challenge.time_limit_seconds,
            "memoryLimitMb": challenge.memory_limit_mb,
            "starterCode": challenge.starter_code,
            "tests": [
                {"testId": t.test_id, "visibility": t.visibility, "points": t.points}
                for t in challenge.tests
            ],
        }
        for challenge in CHALLENGES.values()
    }

    return {
        "submissions.json": submissions,
        "problems.json": problems,
        "challenges.json": manifest,
        "expeditions.json": expedition_manifest(),
        "expedition-runs.json": expedition_run_fixtures(),
    }


def expedition_run_fixtures() -> dict[str, Any]:
    """Wire bodies for expedition runs (contract §8.2): queued, then every verdict."""
    from .main import _run_to_wire  # the API's own serialiser
    from .store import ExpeditionRunRecord

    expedition = get_expedition("expedition-land-office")
    if expedition is None:
        raise RuntimeError("fixture expedition missing")
    stage = "stage-2-ledger"
    runs: dict[str, Any] = {
        "queued": _dump(
            PendingExpeditionRun(
                run_id="00000000-0000-4000-9000-000000000000",
                expedition_id=expedition.id,
                stage_id=stage,
                expedition_version=expedition.version,
                created_at=_CREATED,
                status="queued",
            )
        )
    }
    for index, verdict in enumerate(_VERDICTS, start=1):
        request = ProjectRequest(expedition, stage, {"app/main.py": f"# fake-verdict: {verdict}\n"})
        record = ExpeditionRunRecord(
            run_id=f"00000000-0000-4000-9000-{index:012d}",
            expedition_id=expedition.id,
            stage_id=stage,
            client_key="fixture",
            created_at=_CREATED,
            status="completed",
            completed_at=_COMPLETED,
            graded=grade(request.as_challenge(), asyncio.run(FakeSandbox().run(request))),
        )
        runs[verdict] = _dump(_run_to_wire(record))
    return runs


def expedition_manifest() -> dict[str, Any]:
    """Every expedition as the browser may see it: files and test IDs, never test code."""
    return {expedition.id: expedition.manifest() for expedition in EXPEDITIONS.values()}


def render(data: Any) -> str:
    return json.dumps(data, indent=2, sort_keys=True) + "\n"


def main() -> None:
    CONTRACT_DIR.mkdir(exist_ok=True)
    for name, data in build_fixtures().items():
        (CONTRACT_DIR / name).write_text(render(data), encoding="utf-8")
        print(f"wrote contract/{name}")
    WEB_EXPEDITIONS.parent.mkdir(parents=True, exist_ok=True)
    WEB_EXPEDITIONS.write_text(render(expedition_manifest()), encoding="utf-8")
    print(f"wrote {WEB_EXPEDITIONS.relative_to(WEB_EXPEDITIONS.parents[4])}")


if __name__ == "__main__":
    main()
