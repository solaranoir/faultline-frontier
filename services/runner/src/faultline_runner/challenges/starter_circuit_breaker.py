class CircuitBreaker:
    def __init__(self, threshold: int = 3):
        self.threshold = threshold
        self.failures = 0
        self.state = "closed"

    def record_failure(self) -> None:
        """Count a consecutive failure. Open the breaker at the threshold."""
        pass

    def record_success(self) -> None:
        """Reset the consecutive failure count and close the breaker."""
        pass