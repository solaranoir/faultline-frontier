"""Grading tests for challenge-noisy-neighbor. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import random
from collections import deque

from solution import FairScheduler


def job(tenant: str, n: int) -> dict:
    return {"id": f"{tenant}{n}"}


def drain(scheduler: FairScheduler, complete: bool = True) -> list[str]:
    handed_out = []
    for _ in range(10_000):
        nxt = scheduler.next_job()
        if nxt is None:
            break
        tenant, j = nxt
        handed_out.append(j["id"])
        if complete:
            scheduler.done(tenant)
    return handed_out


def test_noisy_neighbor_single_tenant_fifo():
    scheduler = FairScheduler()
    for n in range(5):
        scheduler.submit("A", job("A", n))
    assert drain(scheduler) == ["A0", "A1", "A2", "A3", "A4"]
    assert scheduler.next_job() is None


def test_noisy_neighbor_round_robin():
    scheduler = FairScheduler()
    for n in range(2):
        for tenant in "ABC":
            scheduler.submit(tenant, job(tenant, n))
    assert drain(scheduler) == ["A0", "B0", "C0", "A1", "B1", "C1"]


def test_noisy_neighbor_does_not_starve():
    scheduler = FairScheduler()
    for n in range(100):
        scheduler.submit("A", job("A", n))
    scheduler.submit("B", job("B", 0))
    assert drain(scheduler)[:3] == ["A0", "B0", "A1"], "B gets the second turn, not the 101st"


def test_noisy_neighbor_leaves_and_reenters():
    scheduler = FairScheduler()
    scheduler.submit("A", job("A", 0))
    for n in range(3):
        scheduler.submit("B", job("B", n))
    assert list(scheduler.active_tenants) == ["A", "B"], "B appears once, however many jobs"
    assert scheduler.next_job() == ("A", {"id": "A0"})
    assert list(scheduler.active_tenants) == ["B"], "A's queue is empty, so A leaves"
    scheduler.submit("A", job("A", 1))
    scheduler.submit("A", job("A", 2))
    assert list(scheduler.active_tenants) == ["B", "A"], "A rejoins at the back, exactly once"
    assert drain(scheduler) == ["B0", "A1", "B1", "A2", "B2"]
    assert list(scheduler.active_tenants) == []


def test_noisy_neighbor_per_tenant_limit():
    scheduler = FairScheduler(max_in_flight_per_tenant=2)
    for n in range(10):
        scheduler.submit("A", job("A", n))
    scheduler.submit("B", job("B", 0))
    first = [scheduler.next_job() for _ in range(3)]
    assert [j["id"] for _, j in first] == ["A0", "B0", "A1"]
    assert scheduler.next_job() is None, "A has 2 in flight and B has nothing waiting"
    scheduler.done("A")
    assert scheduler.next_job() == ("A", {"id": "A2"}), "finishing a job frees a slot"
    assert scheduler.next_job() is None


class Model:
    """The specification, written out step by step."""

    def __init__(self, limit):
        self.limit, self.queues, self.rotation, self.in_flight = limit, {}, [], {}

    def submit(self, tenant, j):
        if not self.queues.get(tenant):
            self.rotation.append(tenant)
        self.queues.setdefault(tenant, deque()).append(j)

    def next_job(self):
        for i, tenant in enumerate(self.rotation):
            if self.limit is None or self.in_flight.get(tenant, 0) < self.limit:
                self.rotation.pop(i)
                j = self.queues[tenant].popleft()
                if self.queues[tenant]:
                    self.rotation.append(tenant)
                self.in_flight[tenant] = self.in_flight.get(tenant, 0) + 1
                return tenant, j
        return None

    def done(self, tenant):
        self.in_flight[tenant] -= 1


def test_noisy_neighbor_random_workloads():
    for seed in range(40):
        rng = random.Random(seed)  # noqa: S311 (seeded test data, not security)
        limit = rng.choice([None, 1, 2, 3])
        real, model = FairScheduler(limit), Model(limit)
        running: list[str] = []
        counter = 0
        for step in range(300):
            action = rng.random()
            if action < 0.45:
                tenant = rng.choice("ABCDE" if rng.random() < 0.3 else "AAAAB")
                counter += 1
                real.submit(tenant, job(tenant, counter))
                model.submit(tenant, job(tenant, counter))
            elif action < 0.8:
                got, want = real.next_job(), model.next_job()
                assert got == want, f"seed {seed}, step {step}: got {got}, expected {want}"
                if want:
                    running.append(want[0])
            elif running:
                tenant = running.pop(rng.randrange(len(running)))
                real.done(tenant)
                model.done(tenant)
            rotation = list(real.active_tenants)
            assert rotation == model.rotation, f"seed {seed}, step {step}: rotation {rotation}"
