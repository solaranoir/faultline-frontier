"""In-memory stores for submissions and expedition runs.

Replaced by PostgreSQL when progress moves server-side. Each keeps at most a fixed
number of records, dropping the oldest.
"""

from collections import OrderedDict
from collections.abc import Mapping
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

    @property
    def key(self) -> str:
        return self.submission_id


@dataclass
class ExpeditionRunRecord:
    run_id: str
    expedition_id: str
    stage_id: str
    client_key: str
    created_at: datetime
    status: Status = "queued"
    completed_at: datetime | None = None
    graded: GradedResult | None = None
    # The learner's editable files, validated. Dropped once graded: nothing is kept.
    files: Mapping[str, str] = field(default_factory=dict, repr=False)

    @property
    def key(self) -> str:
        return self.run_id


class BoundedStore[R: (SubmissionRecord, ExpeditionRunRecord)]:
    def __init__(self, max_entries: int) -> None:
        self._records: OrderedDict[str, R] = OrderedDict()
        self._max_entries = max_entries

    def add(self, record: R) -> None:
        self._records[record.key] = record
        while len(self._records) > self._max_entries:
            self._records.popitem(last=False)

    def get(self, key: str) -> R | None:
        return self._records.get(key)


SubmissionStore = BoundedStore[SubmissionRecord]
ExpeditionRunStore = BoundedStore[ExpeditionRunRecord]
