import asyncio
from collections import OrderedDict
from dataclasses import dataclass


@dataclass(frozen=True)
class Policy:
    name: str
    version: int
    max_retries: int
    regions: tuple[str, ...]


def _int(value, minimum):
    return type(value) is int and value >= minimum


def freeze_policy(raw: dict) -> Policy:
    name, version = raw.get("name"), raw.get("version")
    retries, regions = raw.get("max_retries"), raw.get("regions")
    if not isinstance(name, str):
        raise ValueError("name must be a string")
    if not _int(version, 1):
        raise ValueError("version must be an integer of at least 1")
    if not _int(retries, 0):
        raise ValueError("max_retries must be an integer of at least 0")
    if not isinstance(regions, (list, tuple)) or not all(isinstance(r, str) for r in regions):
        raise ValueError("regions must be a list of strings")
    return Policy(name, version, retries, tuple(regions))


class PolicyCache:
    def __init__(self, fetch_current_version, fetch_policy, clock, version_ttl, maxsize=128):
        self.fetch_current_version = fetch_current_version
        self.fetch_policy = fetch_policy
        self.clock = clock
        self.version_ttl = version_ttl
        self.maxsize = maxsize
        self.versions = {}
        self.policies = OrderedDict()

    def _current(self, name):
        known = self.versions.get(name)
        now = self.clock()
        if known is not None and now - known[1] < self.version_ttl:
            return known[0]
        version = self.fetch_current_version(name)
        self.versions[name] = (version, now)
        return version

    def get(self, name):
        key = (name, self._current(name))
        if key in self.policies:
            self.policies.move_to_end(key)
            return self.policies[key]
        policy = freeze_policy(self.fetch_policy(*key))
        self.policies[key] = policy
        if len(self.policies) > self.maxsize:
            self.policies.popitem(last=False)
        return policy

    def invalidate(self, name):
        self.versions.pop(name, None)


class AsyncPolicyLoader:
    def __init__(self, fetch):
        self.fetch = fetch
        self.done = {}
        self.in_flight = {}

    async def get(self, name, version):
        key = (name, version)
        if key in self.done:
            return self.done[key]
        task = self.in_flight.get(key)
        if task is None:
            task = asyncio.ensure_future(self._load(key))
            self.in_flight[key] = task
        return await asyncio.shield(task)

    async def _load(self, key):
        try:
            policy = freeze_policy(await self.fetch(*key))
            self.done[key] = policy
            return policy
        finally:
            del self.in_flight[key]
