import time
from enum import StrEnum


class State(StrEnum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


class CircuitOpenError(Exception):
    """Raised when a call is rejected without reaching the dependency."""


class AsyncCircuitBreaker:
    def __init__(self, failure_threshold: int = 3, recovery_timeout: float = 10.0,
                 clock=time.monotonic):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.clock = clock              # tests inject a fake clock
        self.state = State.CLOSED
        self.failures = 0
        self.opened_at = 0.0
        self.probe_in_flight = False

    async def call(self, operation):
        """Await operation() through the breaker and return its result.

        CLOSED: call it. Count consecutive failures; open at the threshold.
        OPEN: raise CircuitOpenError until recovery_timeout has passed,
              then admit exactly ONE probe (state HALF_OPEN).
        HALF_OPEN: while the probe runs, every other call raises CircuitOpenError.
        A successful probe closes the breaker; a failed probe reopens it and
        restarts the timeout. Exceptions from operation() propagate.
        """
        pass
