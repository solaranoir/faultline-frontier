from collections.abc import Callable
from typing import Protocol, runtime_checkable


# 1. HealthChecker: a runtime-checkable Protocol whose members are
#      name: str
#      async def check_health(self) -> bool
class HealthChecker(Protocol):
    pass


# 2. Two checkers that satisfy HealthChecker WITHOUT inheriting from it.
class DatabaseChecker:
    """name is "database". Healthy when ping() returns True."""

    def __init__(self, ping: Callable[[], bool]) -> None:
        pass


class QueueChecker:
    """name is "queue". Healthy when depth() is at most max_depth."""

    def __init__(self, depth: Callable[[], int], max_depth: int) -> None:
        pass


# 3. A watch that accepts any HealthChecker.
class Watch:
    def __init__(self) -> None:
        pass

    def add(self, checker: HealthChecker) -> None:
        """Raise TypeError if checker doesn't satisfy HealthChecker, and
        ValueError if a checker with the same name was already added."""
        pass

    async def report(self) -> dict[str, bool]:
        """Await each checker's check_health(), keyed by checker name."""
        pass
