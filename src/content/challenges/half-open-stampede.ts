import { CodingChallengeSchema } from "../../schemas";

export const halfOpenStampedeChallenge = CodingChallengeSchema.parse({
  id: "challenge-half-open-stampede",
  title: "The Proving Grounds: The Half-Open Stampede",
  description: "Implement an async circuit breaker whose recovery admits exactly one probe, even when 20 callers arrive at once.",
  difficulty: "advanced",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import time\nfrom enum import StrEnum\n\n\nclass State(StrEnum):\n    CLOSED = \"closed\"\n    OPEN = \"open\"\n    HALF_OPEN = \"half_open\"\n\n\nclass CircuitOpenError(Exception):\n    \"\"\"Raised when a call is rejected without reaching the dependency.\"\"\"\n\n\nclass AsyncCircuitBreaker:\n    def __init__(self, failure_threshold: int = 3, recovery_timeout: float = 10.0,\n                 clock=time.monotonic):\n        self.failure_threshold = failure_threshold\n        self.recovery_timeout = recovery_timeout\n        self.clock = clock              # tests inject a fake clock\n        self.state = State.CLOSED\n        self.failures = 0\n        self.opened_at = 0.0\n        self.probe_in_flight = False\n\n    async def call(self, operation):\n        \"\"\"Await operation() through the breaker and return its result.\n\n        CLOSED: call it. Count consecutive failures; open at the threshold.\n        OPEN: raise CircuitOpenError until recovery_timeout has passed,\n              then admit exactly ONE probe (state HALF_OPEN).\n        HALF_OPEN: while the probe runs, every other call raises CircuitOpenError.\n        A successful probe closes the breaker; a failed probe reopens it and\n        restarts the timeout. Exceptions from operation() propagate.\n        \"\"\"\n        pass\n",
  instructions: "Implement AsyncCircuitBreaker.call(). While CLOSED, await operation() and count consecutive failures; a success resets the count, and reaching failure_threshold opens the breaker. While OPEN, raise CircuitOpenError without calling the dependency until recovery_timeout seconds have passed on the injected clock; then move to HALF_OPEN and admit exactly one probe. Any call that arrives while the probe is in flight must be rejected with CircuitOpenError immediately, not queued. A successful probe closes the breaker and resets the count; a failed probe reopens it and restarts the timeout. Always let exceptions from operation() propagate to the caller. Hint: on a single event loop, code between two awaits runs without interruption, so decide admission and claim the probe slot before you await anything. Do not change the public names or the constructor signature.",
  expectedFunction: "AsyncCircuitBreaker.call",
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "threshold", name: "Open after three failures", description: "Two consecutive failures leave the breaker CLOSED; the third opens it.", visibility: "public", testId: "half_open_opens_after_threshold", points: 10 },
    { id: "reset", name: "Success resets the count", description: "A success between failures resets the consecutive-failure count.", visibility: "public", testId: "half_open_success_resets_count", points: 10 },
    { id: "open", name: "Reject while open", description: "Before the recovery timeout, calls raise CircuitOpenError and never reach the dependency.", visibility: "public", testId: "half_open_rejects_while_open", points: 10 },
    { id: "probe-ok", name: "Successful probe closes", description: "After the timeout, one probe is admitted; if it succeeds the breaker closes and traffic flows.", visibility: "public", testId: "half_open_probe_success_closes", points: 15 },
    { id: "probe-fail", name: "Failed probe reopens", description: "A failed probe reopens the breaker and restarts the recovery timeout.", visibility: "public", testId: "half_open_probe_failure_reopens", points: 15 },
    { id: "stampede", name: "One probe among 20 callers", description: "20 concurrent calls after the timeout: exactly one reaches the dependency and 19 are rejected.", visibility: "public", testId: "half_open_single_probe_under_concurrency", points: 20 },
    { id: "again", name: "Repeated recovery windows", description: "A custom threshold and timeout are honored, and every recovery window admits exactly one probe, including after a failed one.", visibility: "hidden", testId: "half_open_stampede_after_failed_probe", points: 20 },
  ],
  tags: ["circuit-breaker", "asyncio", "concurrency", "state-machine"],
});
