"""Per-client submission limits (contract section 2.4)."""

import math
from collections import defaultdict, deque
from collections.abc import Callable

WINDOW_SECONDS = 60.0


class RateLimiter:
    def __init__(
        self,
        per_minute: int,
        max_in_flight: int,
        clock: Callable[[], float],
    ) -> None:
        self._per_minute = per_minute
        self._max_in_flight = max_in_flight
        self._clock = clock
        self._history: dict[str, deque[float]] = defaultdict(deque)
        self._in_flight: dict[str, int] = defaultdict(int)

    def check(self, client: str) -> int | None:
        """Return None if allowed (and record it), else seconds to wait."""
        now = self._clock()
        history = self._history[client]
        while history and now - history[0] >= WINDOW_SECONDS:
            history.popleft()

        if self._in_flight[client] >= self._max_in_flight:
            return 1
        if len(history) >= self._per_minute:
            return max(1, math.ceil(WINDOW_SECONDS - (now - history[0])))

        history.append(now)
        self._in_flight[client] += 1
        return None

    def release(self, client: str) -> None:
        if self._in_flight[client] > 0:
            self._in_flight[client] -= 1
        if self._in_flight[client] == 0:
            del self._in_flight[client]
