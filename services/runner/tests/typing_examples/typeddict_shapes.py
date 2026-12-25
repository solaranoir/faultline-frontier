"""Absent keys and None values are different things, and TypedDict says which."""

from typing import NotRequired, Required, TypedDict


class Observation(TypedDict):
    callsign: str
    frequency_khz: float
    signal_db: NotRequired[float]  # the key may be absent
    operator_note: str | None  # the key is always present; its value may be None


class Draft(TypedDict, total=False):  # every key optional...
    callsign: Required[str]  # ...except this one
    frequency_khz: float


ok: Observation = {"callsign": "KK7QEA", "frequency_khz": 7074.0, "operator_note": None}
full: Observation = {
    "callsign": "KK7QEA", "frequency_khz": 7074.0, "signal_db": -12.5, "operator_note": "clear",
}
draft: Draft = {"callsign": "KK7QEA"}

missing: Observation = {"callsign": "KK7QEA", "frequency_khz": 7074.0}  # mypy error: [typeddict-item]
extra: Observation = {"callsign": "KK7QEA", "frequency_khz": 7074.0, "operator_note": None, "band": "40m"}  # mypy error: [typeddict-unknown-key]
wrong: Draft = {"frequency_khz": 7074.0}  # mypy error: [typeddict-item]


def strength(obs: Observation) -> float:
    return obs["signal_db"]  # mypy --strict accepts this; it raises KeyError when absent


def strength_or_default(obs: Observation) -> float:
    return obs.get("signal_db", -120.0)  # absent key handled


def note_length(obs: Observation) -> int:
    return len(obs["operator_note"])  # mypy error: [arg-type]


def note_length_safe(obs: Observation) -> int:
    note = obs["operator_note"]
    return 0 if note is None else len(note)  # None handled
