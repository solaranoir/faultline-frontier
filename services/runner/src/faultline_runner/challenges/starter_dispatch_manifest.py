from typing import Any, NotRequired, TypedDict


class ManifestEntry(TypedDict):
    manifest_id: str  # required, non-empty
    crates: int  # required, an int of at least 0 (bool is not an int here)
    carrier: str | None  # required key; None means "not yet assigned"
    eta_minutes: NotRequired[int]  # may be absent; when present, an int of at least 0


class InvalidEntry(ValueError):
    """Raised for bad input. `field` names the offending key, or None when the
    input isn't an object at all."""

    def __init__(self, field: str | None, message: str) -> None:
        super().__init__(message)
        self.field = field


def parse_entry(raw: Any) -> ManifestEntry:
    """Check raw, which came from JSON, and return a new ManifestEntry.

    - raw must be a dict, else InvalidEntry(None, ...).
    - An unknown key raises InvalidEntry(that key, ...); a missing required key
      raises InvalidEntry(that key, ...).
    - A wrong type or value raises InvalidEntry(that key, ...). eta_minutes
      present with the value None is an error: absent and null differ.
    - Return a new dict: changing it must not change raw. Leave eta_minutes
      out of the result when it was absent from raw.
    """
    pass


def total_eta(entries: list[ManifestEntry]) -> int | None:
    """The sum of eta_minutes over entries that have one, or None if none do."""
    pass


def unassigned(entries: list[ManifestEntry]) -> list[str]:
    """manifest_id of every entry whose carrier is None, in order."""
    pass
