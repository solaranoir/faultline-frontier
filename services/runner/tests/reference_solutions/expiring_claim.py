import threading
from dataclasses import dataclass


@dataclass
class _Lease:
    owner: str | None = None
    token: int = 0  # most recently issued token
    expires_at: float = 0.0
    value: str | None = None


class LeaseManager:
    def __init__(self, clock):
        self.clock = clock
        self._lock = threading.Lock()
        self._leases: dict[str, _Lease] = {}

    def _active(self, lease: _Lease, now: float) -> bool:
        return lease.owner is not None and now < lease.expires_at

    def acquire(self, resource: str, worker: str, ttl: float) -> int | None:
        with self._lock:  # reading the clock and claiming happen as one step
            lease = self._leases.setdefault(resource, _Lease())
            now = self.clock()
            if self._active(lease, now):
                return None
            lease.owner, lease.token, lease.expires_at = worker, lease.token + 1, now + ttl
            return lease.token

    def _holds(self, resource: str, worker: str, token: int) -> _Lease | None:
        lease = self._leases.get(resource)
        if lease is None or lease.owner != worker or lease.token != token:
            return None
        return lease if self._active(lease, self.clock()) else None

    def renew(self, resource: str, worker: str, token: int, ttl: float) -> bool:
        with self._lock:
            lease = self._holds(resource, worker, token)
            if lease is None:
                return False
            lease.expires_at = self.clock() + ttl
            return True

    def release(self, resource: str, worker: str, token: int) -> bool:
        with self._lock:
            lease = self._holds(resource, worker, token)
            if lease is None:
                return False
            lease.owner = None
            return True

    def write(self, resource: str, token: int, value: str) -> bool:
        with self._lock:
            lease = self._leases.get(resource)
            if lease is None or token != lease.token:
                return False
            lease.value = value
            return True

    def read(self, resource: str) -> str | None:
        with self._lock:
            lease = self._leases.get(resource)
            return None if lease is None else lease.value
