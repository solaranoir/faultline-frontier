"""Grading tests for challenge-yesterdays-orders. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import random
from dataclasses import FrozenInstanceError

import pytest
from solution import AsyncPolicyLoader, Policy, PolicyCache, freeze_policy


def raw(name="retry", version=1, max_retries=3, regions=("north", "south")):
    return {"name": name, "version": version, "max_retries": max_retries, "regions": list(regions)}


class Source:
    def __init__(self):
        self.current = {"retry": 1, "timeout": 1}
        self.version_calls, self.policy_calls = [], []
        self.now = 0.0

    def clock(self):
        return self.now

    def fetch_current_version(self, name):
        self.version_calls.append(name)
        return self.current[name]

    def fetch_policy(self, name, version):
        self.policy_calls.append((name, version))
        return raw(name, version, max_retries=version + 2)


def cache(source, ttl=10.0, maxsize=128):
    return PolicyCache(
        source.fetch_current_version, source.fetch_policy, source.clock, ttl, maxsize
    )


def test_pc_freeze_policy():
    data = raw(regions=["north", "south"])
    policy = freeze_policy(data)
    assert policy == Policy("retry", 1, 3, ("north", "south"))
    assert isinstance(policy.regions, tuple)
    data["regions"].append("west")
    data["max_retries"] = 0
    assert policy.regions == ("north", "south") and policy.max_retries == 3, "raw is copied"
    with pytest.raises(FrozenInstanceError):
        policy.max_retries = 9
    assert freeze_policy(raw(regions=("east",))).regions == ("east",)
    assert freeze_policy(raw(max_retries=0)).max_retries == 0


def test_pc_freeze_rejects_invalid():
    bad = [
        raw(name=7),
        raw(version=0),
        raw(version="2"),
        raw(version=True),
        raw(max_retries=-1),
        raw(max_retries=False),
        raw(max_retries=2.0),
        {"name": "retry", "version": 1, "max_retries": 3},
        {**raw(), "regions": "north"},
        {**raw(), "regions": ["north", 5]},
    ]
    for data in bad:
        with pytest.raises(ValueError):
            freeze_policy(data)


def test_pc_version_ttl():
    source = Source()
    c = cache(source, ttl=10.0)
    assert c.get("retry").version == 1
    source.current["retry"] = 2
    source.now = 9.9
    assert c.get("retry").version == 1, "the version answer is reused for less than ttl"
    source.now = 10.0
    assert c.get("retry").version == 2, "at ttl, ask again"
    assert source.version_calls == ["retry", "retry"]


def test_pc_policies_cached_by_version():
    source = Source()
    c = cache(source, ttl=1.0)
    first = c.get("retry")
    source.now = 5.0
    assert c.get("retry") is first, "a version's contents never change"
    source.current["retry"] = 2
    source.now = 10.0
    assert c.get("retry").version == 2
    source.current["retry"] = 1  # rolled back
    source.now = 20.0
    assert c.get("retry") is first, "the old version is still cached"
    assert source.policy_calls == [("retry", 1), ("retry", 2)]
    assert c.get("timeout").name == "timeout", "names are separate"


def test_pc_lru_eviction():
    source = Source()
    c = cache(source, ttl=0.0, maxsize=2)
    for v in (1, 2):
        source.current["retry"] = v
        c.get("retry")
    source.current["retry"] = 1
    c.get("retry")  # touch v1: v2 is now least recently used
    source.current["retry"] = 3
    c.get("retry")  # evicts v2
    source.current["retry"] = 1
    c.get("retry")  # still cached
    source.current["retry"] = 2
    c.get("retry")  # loaded again
    assert source.policy_calls == [("retry", 1), ("retry", 2), ("retry", 3), ("retry", 2)]


def test_pc_invalidate():
    source = Source()
    c = cache(source, ttl=100.0)
    c.get("retry")
    source.current["retry"] = 2
    c.invalidate("retry")
    assert c.get("retry").version == 2
    source.current["retry"] = 1
    c.invalidate("retry")
    assert c.get("retry").version == 1
    c.invalidate("never-seen")
    assert source.policy_calls == [("retry", 1), ("retry", 2)], "invalidate keeps cached policies"


def test_pc_async_single_flight():
    calls = []

    async def fetch(name, version):
        calls.append((name, version))
        await asyncio.sleep(0.01)
        return raw(name, version)

    async def main():
        loader = AsyncPolicyLoader(fetch)
        results = await asyncio.gather(
            *(loader.get("retry", 1) for _ in range(5)), loader.get("retry", 2)
        )
        again = await loader.get("retry", 1)
        return results, again

    results, again = asyncio.run(main())
    assert all(r == results[0] for r in results[:5]) and results[5].version == 2
    assert again is results[0]
    assert sorted(calls) == [("retry", 1), ("retry", 2)], "one fetch per key"


def test_pc_async_failures():
    calls = []

    async def fetch(name, version):
        calls.append((name, version))
        await asyncio.sleep(0.01)
        if len(calls) == 1:
            raise ConnectionError("upstream down")
        return raw(name, version)

    async def main():
        loader = AsyncPolicyLoader(fetch)
        first = await asyncio.gather(
            *(loader.get("retry", 1) for _ in range(3)), return_exceptions=True
        )
        second = await loader.get("retry", 1)
        return first, second

    first, second = asyncio.run(main())
    assert all(isinstance(r, ConnectionError) for r in first), "every waiter sees the failure"
    assert second.version == 1, "a failure is not cached"
    assert calls == [("retry", 1), ("retry", 1)]


def test_pc_randomized():
    for seed in range(80):
        rng = random.Random(9100 + seed)  # noqa: S311 (test data)
        source = Source()
        ttl, maxsize = rng.choice([0.0, 2.0, 5.0]), rng.randint(1, 4)
        c = cache(source, ttl=ttl, maxsize=maxsize)
        seen_at, lru, expected_loads = {}, [], 0
        for _ in range(60):
            action = rng.random()
            if action < 0.2:
                source.current[rng.choice(["retry", "timeout"])] = rng.randint(1, 4)
            elif action < 0.3:
                source.now += rng.choice([0.5, 1.0, 3.0])
            else:
                name = rng.choice(["retry", "timeout"])
                known = seen_at.get(name)
                if known is None or source.now - known[1] >= ttl:
                    seen_at[name] = (source.current[name], source.now)
                key = (name, seen_at[name][0])
                if key in lru:
                    lru.remove(key)
                else:
                    expected_loads += 1
                lru.append(key)
                del lru[:-maxsize]
                got = c.get(name)
                assert (got.name, got.version) == key, f"seed {seed}"
        assert len(source.policy_calls) == expected_loads, f"seed {seed}"
