"""In-memory submission store. Replaced by PostgreSQL when progress moves server-side."""

from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal

from .grading import GradedResult

Status = Literal["queued", "running", "completed"]


@dataclass
class SubmissionRecord:
    submission_id: str
    challenge_id: str
    client_key: str
    created_at: datetime
    status: Status = "queued"
    completed_at: datetime | None = None
    graded: GradedResult | None = None
    source: str = field(default="", repr=False)


class SubmissionStore:
    def __init__(self, max_entries: int) -> None:
        self._records: OrderedDict[str, SubmissionRecord] = OrderedDict()
        self._max_entries = max_entries

    def add(self, record: SubmissionRecord) -> None:
        self._records[record.submission_id] = record
        while len(self._records) > self._max_entries:
            self._records.popitem(last=False)

    def get(self, submission_id: str) -> SubmissionRecord | None:
        return self._records.get(submission_id)
