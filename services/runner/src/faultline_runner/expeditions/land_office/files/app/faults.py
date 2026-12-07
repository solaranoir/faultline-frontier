"""Fault points for The Land Office. Read-only: supplied by the expedition.

Call point("name") at the places a stage's instructions name. Normally it does
nothing. The tests arm a point to make it raise, so you can see what your
service does when it fails there.

The tests can also watch every SQL statement (app/db.py reports each one), to
make filings meet in the worst order on purpose: the same rush every time.
"""

from collections.abc import Callable, Iterator
from contextlib import contextmanager


class InjectedFault(Exception):
    """Raised at an armed fault point."""


_armed: dict[str, int] = {}
_statement_hook: Callable[[str], None] | None = None


def point(name: str) -> None:
    """A place where a test may inject a failure."""
    remaining = _armed.get(name, 0)
    if remaining:
        _armed[name] = remaining - 1
        raise InjectedFault(name)


@contextmanager
def armed(name: str, times: int = 1) -> Iterator[None]:
    """Make point(name) raise the next `times` times it is reached (tests only)."""
    _armed[name] = times
    try:
        yield
    finally:
        _armed.pop(name, None)


def statement(sql: str) -> None:
    """Called by app/db.py before every SQL statement."""
    hook = _statement_hook
    if hook is not None:
        hook(sql)


@contextmanager
def watching_statements(hook: Callable[[str], None]) -> Iterator[None]:
    """Call hook(sql) before every statement while active (tests only)."""
    global _statement_hook
    _statement_hook = hook
    try:
        yield
    finally:
        _statement_hook = None
