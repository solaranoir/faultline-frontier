"""Grading tests for challenge-circuit-breaker. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

from solution import CircuitBreaker


def test_circuit_breaker_threshold():
    breaker = CircuitBreaker()
    for _ in range(3):
        breaker.record_failure()
    assert breaker.state == "open", "three consecutive failures should open the breaker"


def test_circuit_breaker_stays_closed():
    breaker = CircuitBreaker()
    breaker.record_failure()
    breaker.record_failure()
    assert breaker.state == "closed", "two failures are below the default threshold of 3"


def test_circuit_breaker_success_resets():
    breaker = CircuitBreaker()
    breaker.record_failure()
    breaker.record_failure()
    breaker.record_success()
    assert breaker.failures == 0, "a success should reset the consecutive failure count"
    breaker.record_failure()
    breaker.record_failure()
    assert breaker.state == "closed", (
        "failures before a success must not count toward the threshold"
    )


def test_circuit_breaker_custom_threshold():
    breaker = CircuitBreaker(threshold=5)
    for _ in range(4):
        breaker.record_failure()
    assert breaker.state == "closed"
    breaker.record_failure()
    assert breaker.state == "open"
