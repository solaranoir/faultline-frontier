from collections.abc import Callable
from typing import Protocol, runtime_checkable


@runtime_checkable
class HealthChecker(Protocol):
    name: str

    async def check_health(self) -> bool: ...


class DatabaseChecker:
    def __init__(self, ping: Callable[[], bool]) -> None:
        self.name = "database"
        self._ping = ping

    async def check_health(self) -> bool:
        return bool(self._ping())


class QueueChecker:
    def __init__(self, depth: Callable[[], int], max_depth: int) -> None:
        self.name = "queue"
        self._depth = depth
        self._max_depth = max_depth

    async def check_health(self) -> bool:
        return self._depth() <= self._max_depth


class Watch:
    def __init__(self) -> None:
        self._checkers: dict[str, HealthChecker] = {}

    def add(self, checker: HealthChecker) -> None:
        if not isinstance(checker, HealthChecker):
            raise TypeError(f"{checker!r} is not a HealthChecker")
        if checker.name in self._checkers:
            raise ValueError(f"a checker named {checker.name!r} is already watched")
        self._checkers[checker.name] = checker

    async def report(self) -> dict[str, bool]:
        return {name: await checker.check_health() for name, checker in self._checkers.items()}
