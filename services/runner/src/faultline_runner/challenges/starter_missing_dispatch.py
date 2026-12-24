class ConflictingEvent(Exception):
    """The same sequence number arrived with a different payload."""


class BufferFull(Exception):
    """Too many events are already waiting behind a gap."""


class SequenceBuffer:
    """Releases one stream's events in exact sequence order.

    clock is a function returning monotonic seconds (time.monotonic in
    production, a fake in tests). start is the first sequence number not yet
    released, for example the stored checkpoint plus one.
    """

    def __init__(self, clock, gap_timeout: float, start: int = 1, capacity: int = 100):
        self.skipped = []  # (seq, reason) for every event given up on purpose

    @property
    def checkpoint(self) -> int:
        """The last sequence number released or skipped (start - 1 before any)."""
        pass

    def offer(self, seq: int, payload) -> tuple[str, list]:
        """Accept one delivery and return (outcome, released payloads in order).

        outcome is one of:
          "released"         - this delivery let one or more events out
          "buffered"         - it waits for an earlier sequence number
          "duplicate"        - the same seq and an equal payload are already waiting
          "already-released" - seq is at or below the checkpoint; drop it
        Raise ConflictingEvent if seq is waiting with a different payload.
        Raise BufferFull if capacity events are already waiting and seq is not
        the next one needed (the next one is always accepted). Raise ValueError
        if seq is not an int (bool is not accepted) or is less than 1.
        A delivery that raises changes nothing.
        """
        pass

    def stalled(self) -> int | None:
        """Return the missing sequence number once events have waited behind it
        for at least gap_timeout seconds, measured from when that gap opened;
        otherwise None. A gap opens when an event is buffered behind a missing
        number and no gap is open, or when a release leaves events still waiting."""
        pass

    def recover(self, fetch) -> tuple[str, list]:
        """Call fetch(missing_seq) once. If it returns None, return
        ("unavailable", []) and change nothing; otherwise offer the payload
        and return what offer returns."""
        pass

    def skip(self, seq: int, reason: str) -> list:
        """Give up on the missing event on purpose: record (seq, reason) in
        skipped, move past it, and return the payloads that are now released.
        Raise ValueError unless seq is the next missing sequence number."""
        pass
