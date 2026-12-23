import asyncio  # noqa: F401 (for AsyncPolicyLoader)
from collections import OrderedDict  # noqa: F401 (an LRU in a few lines)
from dataclasses import dataclass


@dataclass(frozen=True)
class Policy:
    name: str
    version: int
    max_retries: int
    regions: tuple[str, ...]


def freeze_policy(raw: dict) -> Policy:
    """Build a Policy from a raw dict such as
    {"name": "retry", "version": 2, "max_retries": 5, "regions": ["north", "south"]}.

    regions becomes a tuple, so no caller can change a cached Policy. Raise
    ValueError if name is not a str, version is not an int of at least 1,
    max_retries is not an int of at least 0 (bool counts as neither), or
    regions is not a list or tuple of strings. Changing raw afterwards must not
    change the Policy.
    """
    pass


class PolicyCache:
    """Serve the current Policy for a name.

    fetch_current_version(name) -> int asks which version is current; that
    answer is reused for less than version_ttl seconds by clock().
    fetch_policy(name, version) -> raw dict loads a version, which never
    changes: keep the frozen Policy by (name, version), evicting the least
    recently used once more than maxsize are held.
    """

    def __init__(
        self, fetch_current_version, fetch_policy, clock, version_ttl: float, maxsize: int = 128
    ):
        pass

    def get(self, name: str) -> Policy:
        pass

    def invalidate(self, name: str) -> None:
        """Forget the current version for name, so the next get asks again.
        Cached policies stay: a version's contents never change."""
        pass


class AsyncPolicyLoader:
    """Async loading by (name, version). Concurrent misses for the same key
    share one fetch; results are kept; a failed fetch is not kept, and every
    caller waiting on it gets the exception."""

    def __init__(self, fetch):  # async fetch(name, version) -> raw dict
        pass

    async def get(self, name: str, version: int) -> Policy:
        pass
