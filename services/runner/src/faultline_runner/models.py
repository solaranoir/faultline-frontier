"""Wire models for the runner API. Mirror of src/schemas/code-runner.ts."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Verdict = Literal[
    "accepted",
    "rejected",
    "syntax_error",
    "timeout",
    "memory_limit",
    "runtime_error",
    "internal_error",
]
TestOutcome = Literal["passed", "failed", "error", "skipped"]
ProblemType = Literal[
    "invalid-request",
    "unknown-challenge",
    "source-too-large",
    "rate-limited",
    "not-found",
    "service-unavailable",
    "invalid-workspace",
]


class WireModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
        frozen=True,
    )


class SubmissionRequest(WireModel):
    challenge_id: Annotated[str, Field(min_length=1, max_length=128)]
    # Size is enforced in bytes by the route so it can answer 413, not 400.
    source: str


class PublicTestResult(WireModel):
    test_id: str
    visibility: Literal["public"] = "public"
    outcome: TestOutcome
    points_earned: int
    points_possible: int
    duration_ms: float
    message: str | None = None


class HiddenTestResult(WireModel):
    """Outcome only: hidden tests never carry a message."""

    test_id: str
    visibility: Literal["hidden"] = "hidden"
    outcome: TestOutcome
    points_earned: int
    points_possible: int


TestResult = Annotated[PublicTestResult | HiddenTestResult, Field(discriminator="visibility")]


class Output(WireModel):
    stdout: str
    stderr: str
    truncated: bool


class Limits(WireModel):
    time_limit_seconds: float
    memory_limit_mb: int


class PendingSubmission(WireModel):
    submission_id: str
    challenge_id: str
    created_at: datetime
    status: Literal["queued", "running"]


class CompletedSubmission(WireModel):
    submission_id: str
    challenge_id: str
    created_at: datetime
    status: Literal["completed"] = "completed"
    completed_at: datetime
    verdict: Verdict
    score: int
    points_earned: int
    points_possible: int
    tests: list[TestResult]
    output: Output
    message: str | None = None
    limits: Limits


Submission = PendingSubmission | CompletedSubmission


# Expedition runs (contract §8) -----------------------------------------------


class ExpeditionRunRequest(WireModel):
    expedition_id: Annotated[str, Field(min_length=1, max_length=128)]
    stage_id: Annotated[str, Field(min_length=1, max_length=128)]
    # Paths, contents and sizes are checked against the definition by validate_workspace.
    files: dict[str, str]


class ExpeditionPublicTestResult(WireModel):
    test_id: str
    stage_id: str
    visibility: Literal["public"] = "public"
    outcome: TestOutcome
    duration_ms: float
    message: str | None = None


class ExpeditionHiddenTestResult(WireModel):
    """Outcome only: hidden tests never carry a message."""

    test_id: str
    stage_id: str
    visibility: Literal["hidden"] = "hidden"
    outcome: TestOutcome


ExpeditionTestResult = Annotated[
    ExpeditionPublicTestResult | ExpeditionHiddenTestResult, Field(discriminator="visibility")
]


class PendingExpeditionRun(WireModel):
    run_id: str
    expedition_id: str
    stage_id: str
    expedition_version: int
    created_at: datetime
    status: Literal["queued", "running"]


class CompletedExpeditionRun(WireModel):
    run_id: str
    expedition_id: str
    stage_id: str
    expedition_version: int
    created_at: datetime
    status: Literal["completed"] = "completed"
    completed_at: datetime
    verdict: Verdict
    tests: list[ExpeditionTestResult]
    output: Output
    message: str | None = None
    limits: Limits


ExpeditionRun = PendingExpeditionRun | CompletedExpeditionRun


class Problem(WireModel):
    type: ProblemType
    title: str
    status: int
    detail: str | None = None
    retry_after_seconds: int | None = None


class ProblemError(Exception):
    """Raised by routes; rendered as application/problem+json."""

    def __init__(self, problem: Problem) -> None:
        super().__init__(problem.title)
        self.problem = problem
