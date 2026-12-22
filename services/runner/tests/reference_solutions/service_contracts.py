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


def _is_number(value: Any) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def read_reading(payload: Mapping[str, Any]) -> SolarReading:
    problems: list[str] = []

    timestamp = None
    raw = payload.get("timestamp")
    if raw is None:
        problems.append("timestamp: missing")
    elif not isinstance(raw, str):
        problems.append("timestamp: must be an ISO 8601 string")
    else:
        try:
            timestamp = datetime.fromisoformat(raw)
        except ValueError:
            problems.append("timestamp: not ISO 8601")
        else:
            if timestamp.utcoffset() is None:
                problems.append("timestamp: needs a UTC offset")

    kp = payload.get("kp_index")
    if kp is None:
        problems.append("kp_index: missing")
    elif not _is_number(kp):
        problems.append("kp_index: must be a number")
    elif not 0 <= kp <= 9:
        problems.append("kp_index: out of range 0-9")

    speed = payload.get("speed_km_s")
    if speed is not None:
        if not _is_number(speed):
            problems.append("speed_km_s: must be a number")
        elif speed < 0:
            problems.append("speed_km_s: must not be negative")

    if problems:
        raise ContractViolation(problems)
    return SolarReading(timestamp, float(kp), None if speed is None else float(speed))


@dataclass(frozen=True)
class FieldSpec:
    type: str  # "string", "number" or "timestamp"
    required: bool
    unit: str | None = None


def breaking_changes(
    old: Mapping[str, FieldSpec], new: Mapping[str, FieldSpec], used: Iterable[str]
) -> list[str]:
    found: list[str] = []
    for name in sorted(set(used)):
        before = old.get(name)
        if before is None:
            continue  # we can't rely on a field the old contract never had
        after = new.get(name)
        if after is None:
            found.append(f"{name}: removed")
            continue
        if after.type != before.type:
            found.append(f"{name}: type {before.type} -> {after.type}")
        if after.unit != before.unit:
            found.append(f"{name}: unit {before.unit} -> {after.unit}")
        if before.required and not after.required:
            found.append(f"{name}: no longer required")
    return found
