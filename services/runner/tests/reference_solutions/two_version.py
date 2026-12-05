"""Reference solution for challenge-two-version."""

_MISSING = object()


class InvalidEvent(ValueError):
    """The event is malformed."""


class UnsupportedVersion(ValueError):
    """The event declares a version this consumer does not understand."""


def _field(payload: dict, new: str, old: str):
    values = [payload[name] for name in (new, old) if name in payload]
    if not values:
        return _MISSING
    if len(values) == 2 and values[0] != values[1]:
        raise InvalidEvent(f"{new} and {old} disagree: {values[0]!r} != {values[1]!r}")
    return values[0]


def _required_text(payload: dict, new: str, old: str) -> str:
    value = _field(payload, new, old)
    if value is _MISSING:
        raise InvalidEvent(f"missing {new}")
    if not isinstance(value, str) or not value:
        raise InvalidEvent(f"{new} must be a non-empty string")
    return value


def normalize_event(payload: dict) -> dict:
    version = payload.get("version", 1)
    if type(version) is not int or version not in (1, 2):
        raise UnsupportedVersion(f"unsupported version: {version!r}")
    account_id = _required_text(payload, "account_id", "id")
    display_name = _required_text(payload, "display_name", "name")
    region = payload.get("region") if version == 2 else None
    if region is not None and not isinstance(region, str):
        raise InvalidEvent("region must be a string or null")
    return {"account_id": account_id, "display_name": display_name, "region": region}


def replay(events: list[dict]) -> tuple[dict, list]:
    accounts: dict[str, dict] = {}
    rejected = []
    for index, payload in enumerate(events):
        try:
            record = normalize_event(payload)
        except (InvalidEvent, UnsupportedVersion) as error:
            rejected.append((index, error))
            continue
        known = accounts.get(record["account_id"])
        if known and record["region"] is None:
            record = {**record, "region": known["region"]}
        accounts[record["account_id"]] = record
    return accounts, rejected
