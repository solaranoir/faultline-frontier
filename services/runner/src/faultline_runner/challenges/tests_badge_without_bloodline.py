"""Grading tests for challenge-badge-without-bloodline. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import typing

import pytest
from solution import DatabaseChecker, HealthChecker, QueueChecker, Watch


class FakeChecker:
    """A test double: shaped like a HealthChecker, inherits nothing."""

    def __init__(self, name, healthy):
        self.name, self.healthy, self.calls = name, healthy, 0

    async def check_health(self):
        self.calls += 1
        return self.healthy


class Lantern:
    name = "lantern"

    def shine(self):
        return "light"


class Nameless:
    async def check_health(self):
        return True


def test_badge_protocol_defined():
    assert issubclass(HealthChecker, typing.Protocol), "HealthChecker must be a typing.Protocol"
    assert getattr(HealthChecker, "_is_runtime_protocol", False), (
        "decorate it with @runtime_checkable"
    )
    assert "check_health" in dir(HealthChecker)
    assert "name" in typing.get_type_hints(HealthChecker), "declare name: str on the protocol"


def test_badge_checkers_conform_without_inheriting():
    db = DatabaseChecker(lambda: True)
    queue = QueueChecker(lambda: 3, max_depth=10)
    for checker in (db, queue):
        assert isinstance(checker, HealthChecker)
        assert HealthChecker not in type(checker).__mro__, (
            "satisfy the protocol by shape, not inheritance"
        )
    assert (db.name, queue.name) == ("database", "queue")
    assert asyncio.run(db.check_health()) is True
    assert asyncio.run(DatabaseChecker(lambda: False).check_health()) is False
    assert asyncio.run(queue.check_health()) is True
    assert asyncio.run(QueueChecker(lambda: 10, max_depth=10).check_health()) is True
    assert asyncio.run(QueueChecker(lambda: 11, max_depth=10).check_health()) is False


def test_badge_substitutes_a_test_double():
    watch = Watch()
    fake = FakeChecker("vendor-broker", False)
    watch.add(DatabaseChecker(lambda: True))
    watch.add(fake)
    assert asyncio.run(watch.report()) == {"database": True, "vendor-broker": False}
    assert fake.calls == 1


def test_badge_rejects_incompatible_objects():
    watch = Watch()
    for candidate in (Lantern(), Nameless(), "database", None):
        with pytest.raises(TypeError):
            watch.add(candidate)
    assert asyncio.run(watch.report()) == {}


def test_badge_duplicate_names_rejected():
    watch = Watch()
    watch.add(FakeChecker("database", True))
    with pytest.raises(ValueError):
        watch.add(DatabaseChecker(lambda: True))
    assert asyncio.run(watch.report()) == {"database": True}


def test_badge_report_reflects_current_state():
    depth = [2]
    watch = Watch()
    watch.add(QueueChecker(lambda: depth[0], max_depth=5))
    watch.add(FakeChecker("api", True))
    assert asyncio.run(watch.report()) == {"queue": True, "api": True}
    depth[0] = 9  # the queue backs up between rounds
    assert asyncio.run(watch.report()) == {"queue": False, "api": True}
