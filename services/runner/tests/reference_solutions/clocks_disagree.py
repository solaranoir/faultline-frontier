import time
from collections.abc import Callable


class LamportClock:
    def __init__(self) -> None:
        self.time = 0

    def local(self) -> int:
        self.time += 1
        return self.time

    def send(self) -> int:
        return self.local()

    def receive(self, message_time: int) -> int:
        if type(message_time) is not int or message_time < 1:
            raise ValueError(f"invalid message time: {message_time!r}")
        self.time = max(self.time, message_time) + 1
        return self.time


class VectorClock:
    def __init__(self, name: str) -> None:
        self.name = name
        self.clock: dict[str, int] = {}

    def local(self) -> dict[str, int]:
        self.clock[self.name] = self.clock.get(self.name, 0) + 1
        return dict(self.clock)

    def send(self) -> dict[str, int]:
        return self.local()

    def receive(self, stamp: dict[str, int]) -> dict[str, int]:
        for name, count in stamp.items():
            self.clock[name] = max(self.clock.get(name, 0), count)
        return self.local()


def compare(x: dict[str, int], y: dict[str, int]) -> str:
    names = x.keys() | y.keys()
    le = all(x.get(n, 0) <= y.get(n, 0) for n in names)
    ge = all(x.get(n, 0) >= y.get(n, 0) for n in names)
    if le and ge:
        return "equal"
    if le:
        return "before"
    if ge:
        return "after"
    return "concurrent"


class Deadline:
    def __init__(
        self,
        seconds: float,
        monotonic: Callable[[], float] = time.monotonic,
        wall: Callable[[], float] = time.time,
    ) -> None:
        self._monotonic = monotonic
        self._expires_at = monotonic() + seconds
        self.started_at_wall = wall()

    def remaining(self) -> float:
        return max(0.0, self._expires_at - self._monotonic())

    def expired(self) -> bool:
        return self._monotonic() >= self._expires_at
