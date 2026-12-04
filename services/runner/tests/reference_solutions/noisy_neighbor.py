"""Reference solution for challenge-noisy-neighbor."""

from collections import deque


class FairScheduler:
    def __init__(self, max_in_flight_per_tenant: int | None = None):
        self.max_in_flight_per_tenant = max_in_flight_per_tenant
        self.queues = {}
        self.active_tenants = deque()
        self.in_flight = {}

    def submit(self, tenant_id: str, job: dict) -> None:
        queue = self.queues.setdefault(tenant_id, deque())
        if not queue:
            self.active_tenants.append(tenant_id)
        queue.append(job)

    def _can_run(self, tenant_id: str) -> bool:
        limit = self.max_in_flight_per_tenant
        return limit is None or self.in_flight.get(tenant_id, 0) < limit

    def next_job(self) -> tuple[str, dict] | None:
        runnable = (i for i, t in enumerate(self.active_tenants) if self._can_run(t))
        position = next(runnable, None)
        if position is None:
            return None
        tenant_id = self.active_tenants[position]
        del self.active_tenants[position]
        queue = self.queues[tenant_id]
        job = queue.popleft()
        if queue:
            self.active_tenants.append(tenant_id)
        self.in_flight[tenant_id] = self.in_flight.get(tenant_id, 0) + 1
        return tenant_id, job

    def done(self, tenant_id: str) -> None:
        self.in_flight[tenant_id] -= 1
