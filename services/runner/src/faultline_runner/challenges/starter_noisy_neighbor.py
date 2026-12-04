from collections import deque


class FairScheduler:
    def __init__(self, max_in_flight_per_tenant: int | None = None):
        self.max_in_flight_per_tenant = max_in_flight_per_tenant  # None: no limit
        self.queues = {}  # tenant_id -> deque of that tenant's waiting jobs (FIFO)
        self.active_tenants = deque()  # the rotation: tenants with waiting jobs
        self.in_flight = {}  # tenant_id -> jobs handed out and not yet done

    def submit(self, tenant_id: str, job: dict) -> None:
        """Queue job for tenant_id. A tenant that had no waiting jobs joins the
        back of the rotation; a tenant appears in the rotation at most once."""
        pass

    def next_job(self) -> tuple[str, dict] | None:
        """Hand out the next job, or None if no tenant can run one.

        Look through the rotation from the front. The first tenant below its
        in-flight limit gives up its oldest job and moves to the back of the
        rotation, or leaves it if it has no jobs left. Tenants skipped because
        they are at their limit keep their places.
        """
        pass

    def done(self, tenant_id: str) -> None:
        """A job handed out for tenant_id has finished."""
        pass
