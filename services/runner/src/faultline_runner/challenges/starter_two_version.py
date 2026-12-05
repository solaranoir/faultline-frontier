class InvalidEvent(ValueError):
    """The event is malformed: a required field is missing, empty, the wrong type,
    or two names for the same field disagree."""


class UnsupportedVersion(ValueError):
    """The event declares a version this consumer does not understand."""


def normalize_event(payload: dict) -> dict:
    """Return {"account_id": str, "display_name": str, "region": str | None}.

    Version 1: {"version": 1, "id": ..., "name": ...}; region is None.
    Version 2: {"version": 2, "account_id": ..., "display_name": ..., "region": ...};
        region is optional and may be None.
    A payload without a "version" key is a legacy event: treat it as version 1.
    Any other version value (3, "2", True, None, ...) raises UnsupportedVersion.

    During the migration, producers may send both names for a field ("id" and
    "account_id", "name" and "display_name"). Either name is accepted in either
    version; if both are present they must be equal, or raise InvalidEvent.
    account_id and display_name must be non-empty strings; region must be a
    string or None. Unknown extra fields are ignored. Do not modify the payload.
    """
    pass


def replay(events: list[dict]) -> tuple[dict, list]:
    """Apply account-created events in order, after the consumer was upgraded.

    Return (accounts, rejected): accounts maps account_id to its normalized
    record; rejected is a list of (index, exception) for events that raised
    InvalidEvent or UnsupportedVersion, and replay continues past them.
    A later event for the same account replaces the earlier record, except that
    a missing region (None) never erases a region already known: a v1 event
    does not know the region, which is not the same as having none.
    """
    pass
