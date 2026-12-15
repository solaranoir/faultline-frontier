"""Record payloads. They mirror the browser's Zod schemas (src/progress/progress-schema.ts,
src/bounties/ledger-schema.ts) and forbid unknown fields, so nothing else, such as
source code, can be stored."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints


def instant(value: str) -> datetime:
    """An ISO 8601 timestamp with a time zone, as the browser writes them."""
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        raise ValueError("timestamp needs a time zone")
    return parsed


def _iso(value: str) -> str:
    instant(value)
    return value


# Kept as the browser's own string, so records round-trip byte for byte.
IsoTime = Annotated[str, StringConstraints(max_length=40), AfterValidator(_iso)]

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,100}$")]
ItemId = Annotated[str, StringConstraints(min_length=1, max_length=100)]


class Strict(BaseModel):
    # Strict: no coercion (no "50" for 50, no "true" for true), as in the browser.
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)


class Answer(Strict):
    chosen: list[Annotated[str, StringConstraints(max_length=100)]] = Field(max_length=20)
    correct: bool


class QuizAttempt(Strict):
    id: UUID
    score: float = Field(ge=0, le=100)
    passed: bool
    completedAt: IsoTime
    answers: dict[ItemId, Answer] | None = Field(default=None, max_length=100)


class ChallengeAttempt(Strict):
    id: UUID
    score: int = Field(ge=0, le=100)
    passed: bool
    verdict: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    completedAt: IsoTime
    tests: dict[ItemId, Literal["passed", "failed", "error", "skipped"]] | None = Field(
        default=None, max_length=200
    )


class LabModel(Strict):
    id: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    version: int = Field(gt=0)


class LabRun(Strict):
    id: UUID
    labId: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    model: LabModel
    seed: int
    controls: dict[
        Annotated[str, StringConstraints(max_length=100)],
        float | int | Annotated[str, StringConstraints(max_length=100)],
    ] = Field(max_length=50)
    status: Literal["completed", "budget-exhausted", "error"]
    goals: dict[ItemId, Literal["met", "not-met", "no-data", "not-evaluated"]] = Field(
        max_length=50
    )
    # Added in 7.6 (decision issue 372, item 3). Older runs have none.
    assertions: (
        dict[ItemId, Literal["passed", "failed", "inconclusive", "not-evaluated"]] | None
    ) = Field(default=None, max_length=20)
    traceHash: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{8}$")]
    # Added in 7.6 (decision issue 372, item 4): the run's faults, fingerprinted.
    workload: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{8}$")] | None = None
    completedAt: IsoTime


class ExpeditionRun(Strict):
    """A graded expedition stage (ADR 0005 §9): outcomes only, never the learner's files."""

    id: UUID
    stageId: Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,63}$")]
    version: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
    passed: bool
    verdict: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    completedAt: IsoTime
    tests: dict[ItemId, Literal["passed", "failed", "error", "skipped"]] | None = Field(
        default=None, max_length=200
    )


class Completion(Strict):
    which: Literal["lesson", "simulation"]
    at: IsoTime


class Reward(Strict):
    title: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    points: int = Field(ge=0)


class Snapshot(Strict):
    title: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    kind: Literal["quiz", "challenge", "lab"]
    ref: Slug
    rank: Literal["greenhorn", "deputy", "marshal"]
    reward: Reward


class Reason(Strict):
    code: Annotated[str, StringConstraints(min_length=1, max_length=40)]
    rank: Literal["greenhorn", "deputy", "marshal"]
    tierSize: int = Field(ge=0)


class EvidenceRef(Strict):
    completedAt: IsoTime


AssignmentStatus = Literal["assigned", "expired", "claimed", "claimed-late"]


class BountyAssignment(Strict):
    localDate: Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]
    timeZone: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    catalogVersion: int = Field(gt=0)
    assignedAt: IsoTime
    snapshot: Snapshot
    reason: Reason | None = None
    status: AssignmentStatus
    evidenceRef: EvidenceRef | None = None


class BountySeed(Strict):
    learnerSeed: int = Field(ge=0, le=0xFFFFFFFF)


# Each record: its kind, the lesson it belongs to (where it has one), and its body.
class QuizAttemptRecord(Strict):
    kind: Literal["quiz-attempt"]
    slug: Slug
    body: QuizAttempt


class ChallengeAttemptRecord(Strict):
    kind: Literal["challenge-attempt"]
    slug: Slug
    body: ChallengeAttempt


class LabRunRecord(Strict):
    kind: Literal["lab-run"]
    slug: Slug
    body: LabRun


class ExpeditionRunRecord(Strict):
    kind: Literal["expedition-run"]
    slug: Slug  # the expedition's
    body: ExpeditionRun


class CompletionRecord(Strict):
    kind: Literal["completion"]
    slug: Slug
    body: Completion


class BountyAssignmentRecord(Strict):
    kind: Literal["bounty-assignment"]
    body: BountyAssignment


class BountySeedRecord(Strict):
    kind: Literal["bounty-seed"]
    body: BountySeed


Record = Annotated[
    QuizAttemptRecord
    | ChallengeAttemptRecord
    | LabRunRecord
    | ExpeditionRunRecord
    | CompletionRecord
    | BountyAssignmentRecord
    | BountySeedRecord,
    Field(discriminator="kind"),
]


class Batch(Strict):
    records: list[Record] = Field(min_length=1)
