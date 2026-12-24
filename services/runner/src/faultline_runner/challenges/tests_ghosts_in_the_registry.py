"""Grading tests for challenge-ghosts-in-the-registry. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
The sandbox runs CPython; gc.collect() makes cycles collectable before each check.
"""

import gc
import weakref

import pytest
from solution import ConnectionRegistry


class Connection:
    def __init__(self, name):
        self.name = name
        self.closed = 0

    def close(self):
        self.closed += 1


def test_gr_positive_ownership():
    registry = ConnectionRegistry()
    owner = Connection("primary")
    registry.register("primary", owner)
    gc.collect()
    assert registry.get("primary") is owner, "alive while its owner holds it"
    assert registry.names() == ["primary"] and len(registry) == 1


def test_gr_negative_ownership():
    registry = ConnectionRegistry()
    owner = Connection("primary")
    probe = weakref.ref(owner)
    registry.register("primary", owner)
    assert registry.names() == ["primary"] and registry.get("primary") is owner
    del owner
    gc.collect()
    assert probe() is None, "the registry kept it alive"
    assert registry.get("primary") is None
    assert registry.names() == [] and len(registry) == 0


def test_gr_get_is_safe():
    registry = ConnectionRegistry()
    assert registry.get("never") is None
    a = Connection("a")
    registry.register("a", a)
    found = registry.get("a")
    del a
    gc.collect()
    assert registry.get("a") is found, "a returned reference is the caller's: it keeps the object"
    del found
    gc.collect()
    assert registry.get("a") is None


def test_gr_names_skip_the_dead():
    registry = ConnectionRegistry()
    keep = [Connection(n) for n in ("west", "east")]
    for c in keep:
        registry.register(c.name, c)
    registry.register("north", Connection("north"))  # nobody owns this one
    gc.collect()
    assert registry.names() == ["east", "west"]
    assert len(registry) == 2


def test_gr_replace():
    registry = ConnectionRegistry()
    old, new = Connection("old"), Connection("new")
    registry.register("primary", old)
    registry.register("primary", new)
    assert registry.get("primary") is new
    del new
    gc.collect()
    assert registry.get("primary") is None, "the replaced connection doesn't come back"
    assert old.closed == 0


def test_gr_close_all():
    registry = ConnectionRegistry()
    a, b = Connection("a"), Connection("b")
    registry.register("a", a)
    registry.register("b", b)
    registry.register("c", Connection("c"))
    gc.collect()
    assert registry.close_all() == 2
    assert (a.closed, b.closed) == (1, 1), "each live connection closed once"
    assert registry.names() == [] and registry.get("a") is None
    assert registry.close_all() == 0


def test_gr_eligibility():
    registry = ConnectionRegistry()
    for value in (42, "dsn", (1, 2), [1], {"a": 1}):
        with pytest.raises(TypeError):
            registry.register("bad", value)
    assert registry.names() == []
    for name in ("", None, 7):
        with pytest.raises(ValueError):
            registry.register(name, Connection("x"))
    assert len(registry) == 0
