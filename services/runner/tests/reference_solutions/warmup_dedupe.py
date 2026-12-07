from collections.abc import Callable
from threading import Lock
from typing import Any


class KeyReuseError(Exception):
    """The idempotency key was already used for a different request."""


class IdempotentHandler:
    def __init__(self, apply: Callable[[dict], Any]):
        self._apply = apply
        self._lock = Lock()
        self._results = {}

    def handle(self, key: str, body: dict) -> Any:
        with self._lock:
            if key in self._results:
                stored_body, result = self._results[key]
                if stored_body != body:
                    raise KeyReuseError(key)
                return result
            result = self._apply(body)
            self._results[key] = (dict(body), result)
            return result
