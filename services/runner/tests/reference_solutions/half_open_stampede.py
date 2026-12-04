import time
from enum import StrEnum


class State(StrEnum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


class CircuitOpenError(Exception):
    """Raised when a call is rejected without reaching the dependency."""


class AsyncCircuitBreaker:
    def __init__(
        self, failure_threshold: int = 3, recovery_timeout: float = 10.0, clock=time.monotonic
    ):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.clock = clock
        self.state = State.CLOSED
        self.failures = 0
        self.opened_at = 0.0
        self.probe_in_flight = False

    def _open(self) -> None:
        self.state = State.OPEN
        self.opened_at = self.clock()

    async def call(self, operation):
        # Admission runs without an await, so on one event loop it is atomic.
        if self.state == State.OPEN:
            if self.clock() - self.opened_at < self.recovery_timeout:
                raise CircuitOpenError("circuit open")
            self.state = State.HALF_OPEN
        if self.state == State.HALF_OPEN:
            if self.probe_in_flight:
                raise CircuitOpenError("recovery probe in flight")
            self.probe_in_flight = True
            try:
                result = await operation()
            except Exception:
                self._open()
                raise
            finally:
                self.probe_in_flight = False
            self.state = State.CLOSED
            self.failures = 0
            return result

        try:
            result = await operation()
        except Exception:
            self.failures += 1
            if self.failures >= self.failure_threshold and self.state == State.CLOSED:
                self._open()
            raise
        self.failures = 0
        return result
