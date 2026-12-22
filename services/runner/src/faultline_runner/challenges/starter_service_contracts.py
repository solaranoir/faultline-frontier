from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass(frozen=True)
class SolarReading:
    timestamp: datetime  # timezone-aware
    kp_index: float  # planetary K index, 0 to 9
    speed_km_s: float | None  # solar wind speed in km/s; optional


class ContractViolation(ValueError):
    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems  # each starts with the field name and a colon


def read_reading(payload: Mapping[str, Any]) -> SolarReading:
    """Read one provider response as a tolerant reader that is strict about what it uses.

    - Ignore fields you don't use: the provider may add fields at any time.
    - timestamp (required): an ISO 8601 string with a UTC offset, such as
      "2026-10-19T12:00:00Z". A number, or a time without an offset, is a problem.
    - kp_index (required): an int or float from 0 to 9. A string such as "4.0"
      or a bool is a problem: don't coerce.
    - speed_km_s (optional, may be missing or None): if present, a number >= 0.
    Collect every problem, each as "<field>: <reason>", in the order
    timestamp, kp_index, speed_km_s, and raise ContractViolation(problems).
    """
    pass


@dataclass(frozen=True)
class FieldSpec:
    type: str  # "string", "number" or "timestamp"
    required: bool
    unit: str | None = None


def breaking_changes(
    old: Mapping[str, FieldSpec], new: Mapping[str, FieldSpec], used: Iterable[str]
) -> list[str]:
    """Changes from old to new that break a tolerant consumer of these fields.

    Only fields in used matter, checked in sorted order. For each, report:
    - "<field>: removed" if new no longer has it; otherwise, in this order,
    - "<field>: type <old> -> <new>" if its type changed,
    - "<field>: unit <old> -> <new>" if its unit changed,
    - "<field>: no longer required" if it was required and now is not.
    Added fields and changes to unused fields are not breaking.
    """
    pass
