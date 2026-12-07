"""Fault points for stage 4. Read-only: supplied by the expedition.

Call point("name") at the places named in the stage's instructions. Normally it does
nothing. The tests arm a point to make it raise, so you can see what your service
does when it fails there.
"""

from contextlib import contextmanager


class InjectedFault(Exception):
    """Raised at an armed fault point."""


_armed: dict[str, int] = {}


def point(name: str) -> None:
    """A place where a test may inject a failure."""
    remaining = _armed.get(name, 0)
    if remaining:
        _armed[name] = remaining - 1
        raise InjectedFault(name)


@contextmanager
def armed(name: str, times: int = 1):
    """Make point(name) raise the next `times` times it is reached (tests only)."""
    _armed[name] = times
    try:
        yield
    finally:
        _armed.pop(name, None)
