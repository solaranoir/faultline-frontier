import time
from collections.abc import Callable


class LamportClock:
    """One counter for one process. Every method returns the new time."""

    def __init__(self) -> None:
        self.time = 0

    def local(self) -> int:
        """A local event: add one."""
        pass

    def send(self) -> int:
        """Sending is an event: add one; the message carries the result."""
        pass

    def receive(self, message_time: int) -> int:
        """Set the time to max(own, message_time) + 1. Raise ValueError if
        message_time is not an int of at least 1 (bool is not accepted)."""
        pass


class VectorClock:
    """One counter per process name. Stamps are plain dicts of name -> count;
    return a new dict every time, so changing a stamp never changes the clock."""

    def __init__(self, name: str) -> None:
        self.name = name

    def local(self) -> dict[str, int]:
        pass

    def send(self) -> dict[str, int]:
        pass

    def receive(self, stamp: dict[str, int]) -> dict[str, int]:
        """Take the element-wise maximum with stamp, then count the receipt."""
        pass


def compare(x: dict[str, int], y: dict[str, int]) -> str:
    """Return "before", "after", "equal" or "concurrent". A missing name counts as 0."""
    pass


class Deadline:
    """A local deadline measured on monotonic(); started_at_wall records wall()
    at creation, for logs only. Moving the wall clock never changes expired()."""

    def __init__(
        self,
        seconds: float,
        monotonic: Callable[[], float] = time.monotonic,
        wall: Callable[[], float] = time.time,
    ) -> None:
        pass

    def remaining(self) -> float:
        """Seconds left, never below 0.0."""
        pass

    def expired(self) -> bool:
        """True once at least `seconds` have passed on the monotonic clock."""
        pass
