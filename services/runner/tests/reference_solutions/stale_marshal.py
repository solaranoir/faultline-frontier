from threading import Lock


class FencedStateStore:
    def __init__(self):
        self._lock = Lock()
        self._records = {}

    def write(self, key: str, value: str, token: int) -> bool:
        with self._lock:
            _, stored_token = self._records.get(key, (None, -1))
            if token < stored_token:
                return False
            self._records[key] = (value, token)
            return True

    def read(self, key: str) -> tuple[str, int] | None:
        with self._lock:
            return self._records.get(key)
