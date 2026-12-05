"""Grading tests for challenge-cache-creek. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio

import pytest
from solution import AsyncCache


class FakeClock:
    def __init__(self, now: float = 0.0):
        self.now = now

    def __call__(self) -> float:
        return self.now


class Upstream:
    """A fetcher factory that counts calls and can be held open."""

    def __init__(self):
        self.calls: list[str] = []
        self.active = 0
        self.peak = 0
        self.gate = asyncio.Event()

    def fetcher(self, key, *, fail: bool = False, hold: bool = True):
        async def fetch():
            self.calls.append(key)
            number = len(self.calls)
            self.active += 1
            self.peak = max(self.peak, self.active)
            try:
                if hold:
                    await self.gate.wait()
                if fail:
                    raise ConnectionError(f"upstream failed for {key}")
                return f"value-{key}-{number}"
            finally:
                self.active -= 1

        return fetch


async def settle(rounds: int = 10) -> None:
    for _ in range(rounds):
        await asyncio.sleep(0)


def run(scenario):
    async def guarded():
        return await asyncio.wait_for(scenario(), timeout=5)

    return asyncio.run(guarded())


def test_cache_creek_coalesce_100():
    async def scenario():
        cache, up = AsyncCache(FakeClock(), ttl=10), Upstream()
        callers = [asyncio.create_task(cache.get("hot", up.fetcher("hot"))) for _ in range(100)]
        await settle()
        up.gate.set()
        results = await asyncio.gather(*callers)
        assert up.calls == ["hot"], f"expected one fetch, got {len(up.calls)}"
        assert set(results) == {"value-hot-1"}
        assert cache.inflight == {}, "a finished fetch must leave self.inflight"
        assert await cache.get("hot", up.fetcher("hot")) == "value-hot-1", "the value is cached"
        assert len(up.calls) == 1

    run(scenario)


def test_cache_creek_distinct_keys_concurrent():
    async def scenario():
        cache, up = AsyncCache(FakeClock(), ttl=10, max_fetches=4), Upstream()
        callers = [asyncio.create_task(cache.get(k, up.fetcher(k))) for k in ("a", "b", "c")]
        await settle()
        assert up.peak == 3, f"three keys should fetch at once, peak was {up.peak}"
        up.gate.set()
        assert await asyncio.gather(*callers) == ["value-a-1", "value-b-2", "value-c-3"]

    run(scenario)


def test_cache_creek_failure_not_cached():
    async def scenario():
        cache, up = AsyncCache(FakeClock(), ttl=10), Upstream()
        callers = [
            asyncio.create_task(cache.get("k", up.fetcher("k", fail=True))) for _ in range(5)
        ]
        await settle()
        up.gate.set()
        results = await asyncio.gather(*callers, return_exceptions=True)
        assert all(isinstance(r, ConnectionError) for r in results), results
        assert len(up.calls) == 1, "the waiting callers share the failed fetch"
        assert cache.inflight == {}, "a failed fetch must leave self.inflight"
        assert await cache.get("k", up.fetcher("k")) == "value-k-2", "the next get retries"

    run(scenario)


def test_cache_creek_cancel_one_caller():
    async def scenario():
        cache, up = AsyncCache(FakeClock(), ttl=10), Upstream()
        first = asyncio.create_task(cache.get("k", up.fetcher("k")))
        second = asyncio.create_task(cache.get("k", up.fetcher("k")))
        await settle()
        first.cancel()
        with pytest.raises(asyncio.CancelledError):
            await first
        up.gate.set()
        assert await second == "value-k-1", "the other caller still gets the shared result"
        assert len(up.calls) == 1
        assert await cache.get("k", up.fetcher("k")) == "value-k-1", "and it was cached"

    run(scenario)


def test_cache_creek_ttl_with_jitter():
    async def scenario():
        clock = FakeClock()
        draws = iter([0.5, 0.0, 0.0, 0.0])
        cache = AsyncCache(clock, ttl=10, jitter=5, rng=lambda: next(draws))
        up = Upstream()
        up.gate.set()
        assert await cache.get("a", up.fetcher("a")) == "value-a-1"  # expires at 12.5
        assert await cache.get("b", up.fetcher("b")) == "value-b-2"  # expires at 10.0
        clock.now = 9.999
        assert await cache.get("b", up.fetcher("b")) == "value-b-2", "fresh until 10.0"
        clock.now = 10.0
        assert await cache.get("b", up.fetcher("b")) == "value-b-3", "expired at exactly 10.0"
        assert await cache.get("a", up.fetcher("a")) == "value-a-1", "jitter extends a to 12.5"
        clock.now = 12.499
        assert await cache.get("a", up.fetcher("a")) == "value-a-1"
        clock.now = 12.5
        assert await cache.get("a", up.fetcher("a")) == "value-a-4", "expired at 12.5"
        assert up.calls == ["a", "b", "b", "a"]

    run(scenario)


def test_cache_creek_upstream_cap():
    async def scenario():
        cache, up = AsyncCache(FakeClock(), ttl=10, max_fetches=3), Upstream()
        keys = [f"k{i}" for i in range(10)]
        callers = [asyncio.create_task(cache.get(k, up.fetcher(k))) for k in keys]
        late = [asyncio.create_task(cache.get("k9", up.fetcher("k9"))) for _ in range(5)]
        await settle()
        assert up.active == 3, f"at most 3 fetches at once, {up.active} running"
        up.gate.set()
        await asyncio.gather(*callers, *late)
        assert up.peak == 3, f"peak upstream concurrency was {up.peak}"
        assert sorted(up.calls) == sorted(keys), "queued keys still coalesce: one fetch each"
        assert cache.inflight == {}

        # A failed fetch must give its slot back.
        cache, up = AsyncCache(FakeClock(), ttl=10, max_fetches=1), Upstream()
        up.gate.set()
        with pytest.raises(ConnectionError):
            await cache.get("bad", up.fetcher("bad", fail=True))
        assert await cache.get("good", up.fetcher("good")) == "value-good-2"

    run(scenario)
