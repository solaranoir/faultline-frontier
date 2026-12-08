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
        """Apply `body` at most once per idempotency key.

        - New key: call self._apply(body), remember the result, return it.
        - Same key, same body: return the remembered result; don't apply again.
        - Same key, different body: raise KeyReuseError.
        - If apply raises, remember nothing, so a retry can try again.
        """
        pass
