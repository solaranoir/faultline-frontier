"""Grading tests for challenge-adaptive-client. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio

import pytest
from solution import AdaptiveClient, Overloaded


class Dependency:
    """A fake dependency: by default answers at once; can hang, fail, or wait on a gate."""

    def __init__(self):
        self.active = 0
        self.peak = 0
        self.calls = 0
        self.gates: dict[str, asyncio.Event] = {}

    async def call(self, mode="ok"):
        self.calls += 1
        self.active += 1
        self.peak = max(self.peak, self.active)
        try:
            await asyncio.sleep(0)
            if mode == "hang":
                await asyncio.sleep(3600)
            if mode == "driver_timeout":
                raise TimeoutError("the driver gave up first")
            if mode == "fail":
                raise ConnectionError("dependency refused")
            if mode in self.gates:
                await self.gates[mode].wait()
            return f"result:{mode}"
        finally:
            self.active -= 1

    def gate(self, name):
        self.gates[name] = asyncio.Event()
        return self.gates[name]


async def settle(rounds=10):
    for _ in range(rounds):
        await asyncio.sleep(0)


def run(scenario):
    async def guarded():
        return await asyncio.wait_for(scenario(), timeout=3)

    return asyncio.run(guarded())


def test_adaptive_client_healthy_increases():
    async def scenario():
        dep = Dependency()
        client = AdaptiveClient(dep.call, initial_limit=10)
        for _ in range(5):
            assert await client.request() == "result:ok"
        assert client.limit == 15, f"each success adds 1: expected 15, got {client.limit}"
        assert client.in_flight == 0

    run(scenario)


def test_adaptive_client_timeout_decreases():
    async def scenario():
        dep = Dependency()
        client = AdaptiveClient(dep.call, initial_limit=10, timeout=0.02)
        with pytest.raises(TimeoutError):
            await client.request("hang")
        assert client.limit == 5, f"a timeout halves the limit: expected 5, got {client.limit}"
        assert client.in_flight == 0, "a timed-out request is no longer in flight"
        with pytest.raises(ConnectionError):
            await client.request("fail")
        assert client.limit == 5, "other errors do not change the limit"
        assert client.in_flight == 0

    run(scenario)


def test_adaptive_client_floor_and_ceiling():
    async def scenario():
        dep = Dependency()
        client = AdaptiveClient(dep.call, initial_limit=10, minimum_limit=2, timeout=0.01)
        seen = []
        for _ in range(4):
            with pytest.raises(TimeoutError):
                await client.request("hang")
            seen.append(client.limit)
        assert seen == [5, 2, 2, 2], f"halving stops at the minimum: {seen}"

        client = AdaptiveClient(dep.call, initial_limit=48, maximum_limit=50)
        for _ in range(5):
            await client.request()
        assert client.limit == 50, f"growth stops at the maximum, got {client.limit}"

    run(scenario)


def test_adaptive_client_cancel_releases():
    async def scenario():
        dep = Dependency()
        dep.gate("slow")
        client = AdaptiveClient(dep.call, initial_limit=1)
        task = asyncio.create_task(client.request("slow"))
        await settle()
        assert client.in_flight == 1
        with pytest.raises(Overloaded):
            await client.request()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert client.in_flight == 0, "cancellation must release the slot"
        assert client.limit == 1, "cancellation is not a sign of overload"
        assert await client.request() == "result:ok", "the freed slot is usable"

    run(scenario)


def test_adaptive_client_respects_limit():
    async def scenario():
        dep = Dependency()
        gate = dep.gate("slow")
        client = AdaptiveClient(dep.call, initial_limit=3)
        tasks = [asyncio.create_task(client.request("slow")) for _ in range(5)]
        await settle()
        assert dep.calls == 3, f"only 3 requests may reach the dependency, {dep.calls} did"
        gate.set()
        results = await asyncio.gather(*tasks, return_exceptions=True)
        rejected = [r for r in results if isinstance(r, Overloaded)]
        assert len(rejected) == 2, f"the other 2 are rejected with Overloaded: {results}"
        assert dep.peak == 3 and client.in_flight == 0

    run(scenario)


def test_adaptive_client_lowered_limit():
    async def scenario():
        dep = Dependency()
        gates = [dep.gate(f"slow{i}") for i in range(3)]
        client = AdaptiveClient(dep.call, initial_limit=4, minimum_limit=1, timeout=5)
        running = [asyncio.create_task(client.request(f"slow{i}")) for i in range(3)]
        await settle()
        with pytest.raises(TimeoutError):
            await client.request("driver_timeout")  # the 4th slot times out: 4 -> 2
        assert client.limit == 2 and client.in_flight == 3
        assert not any(t.done() for t in running), "running requests are not cancelled"
        with pytest.raises(Overloaded):
            await client.request()  # 3 in flight > limit 2

        gates[0].set()
        await running[0]  # success: limit 3, in flight 2
        assert (client.limit, client.in_flight) == (3, 2)
        late = asyncio.create_task(client.request("late"))
        dep.gate("late")
        await settle()
        assert client.in_flight == 3, "2 < 3, so a new request is admitted again"
        with pytest.raises(Overloaded):
            await client.request()

        for gate in (*gates[1:], dep.gates["late"]):
            gate.set()
        await asyncio.gather(*running[1:], late)
        assert (client.limit, client.in_flight) == (6, 0)
        assert dep.peak == 4

    run(scenario)
