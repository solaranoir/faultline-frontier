import threading


class LeaseManager:
    def __init__(self, clock):
        self.clock = clock  # call it to get the current time in seconds (a float)
        self._lock = threading.Lock()
        self._leases = {}

    def acquire(self, resource: str, worker: str, ttl: float) -> int | None:
        """Grant worker a lease on resource for ttl seconds, if no lease is active.

        A lease is active while clock() < expires_at: it has expired at exactly
        expires_at. Return the new fencing token, or None if someone else (or
        worker itself) holds an active lease. Tokens start at 1 for each resource
        and strictly increase; a token is never issued twice.
        """
        pass

    def renew(self, resource: str, worker: str, token: int, ttl: float) -> bool:
        """Extend the active lease to clock() + ttl.

        Only the current holder with the current token may renew, and only
        while the lease is still active. Return True if renewed.
        """
        pass

    def release(self, resource: str, worker: str, token: int) -> bool:
        """End the holder's active lease early so another worker can acquire.

        Return True if the lease was released.
        """
        pass

    def write(self, resource: str, token: int, value: str) -> bool:
        """The protected storage: accept the write only if token is the most
        recently issued token for resource. Return True if accepted.
        """
        pass

    def read(self, resource: str) -> str | None:
        """Return the last accepted value for resource, or None."""
        pass
