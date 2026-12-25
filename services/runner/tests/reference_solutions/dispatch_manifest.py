from typing import Any, NotRequired, TypedDict


class ManifestEntry(TypedDict):
    manifest_id: str
    crates: int
    carrier: str | None
    eta_minutes: NotRequired[int]


class InvalidEntry(ValueError):
    def __init__(self, field: str | None, message: str) -> None:
        super().__init__(message)
        self.field = field


def _count(value: Any) -> bool:
    return type(value) is int and value >= 0


def parse_entry(raw: Any) -> ManifestEntry:
    if not isinstance(raw, dict):
        raise InvalidEntry(None, "expected an object")
    known = ManifestEntry.__required_keys__ | ManifestEntry.__optional_keys__
    for key in raw:
        if key not in known:
            raise InvalidEntry(key, f"unknown key {key!r}")
    for key in sorted(ManifestEntry.__required_keys__):
        if key not in raw:
            raise InvalidEntry(key, f"missing key {key!r}")
    manifest_id, crates, carrier = raw["manifest_id"], raw["crates"], raw["carrier"]
    if not isinstance(manifest_id, str) or not manifest_id:
        raise InvalidEntry("manifest_id", "manifest_id must be a non-empty string")
    if not _count(crates):
        raise InvalidEntry("crates", "crates must be an int of at least 0")
    if carrier is not None and not isinstance(carrier, str):
        raise InvalidEntry("carrier", "carrier must be a string or null")
    entry: ManifestEntry = {"manifest_id": manifest_id, "crates": crates, "carrier": carrier}
    if "eta_minutes" in raw:
        if not _count(raw["eta_minutes"]):
            raise InvalidEntry("eta_minutes", "eta_minutes must be an int of at least 0")
        entry["eta_minutes"] = raw["eta_minutes"]
    return entry


def total_eta(entries: list[ManifestEntry]) -> int | None:
    etas = [e["eta_minutes"] for e in entries if "eta_minutes" in e]
    return sum(etas) if etas else None


def unassigned(entries: list[ManifestEntry]) -> list[str]:
    return [e["manifest_id"] for e in entries if e["carrier"] is None]
