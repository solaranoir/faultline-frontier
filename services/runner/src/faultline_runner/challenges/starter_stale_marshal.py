from threading import Lock

class FencedStateStore:
    def __init__(self):
        self._lock = Lock()
        self._records = {}

    def write(self, key: str, value: str, token: int) -> bool:
        """Accept a write if token >= the stored token.
        Return False for stale writes; True for accepted writes.
        A new key starts at token -1. Keep check and update atomic.
        """
        pass

    def read(self, key: str) -> tuple[str, int] | None:
        """Return (value, token), or None if missing."""
        pass