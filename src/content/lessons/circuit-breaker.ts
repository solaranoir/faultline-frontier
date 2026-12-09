
import {
  LessonSchema,
  SimulationSchema,
  QuizSchema,
  CodingChallengeSchema,
} from "../../schemas";

export const circuitBreakerLesson = LessonSchema.parse({
  id: "lesson-circuit-breaker",
  slug: "circuit-breaker-recovery",
  title: "Circuit Breaker Recovery",
  summary: "Learn how services recover safely.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 25,

  learningObjectives: [
    "Explain circuit breaker states",
    "Identify unsafe recovery behavior",
    "Test half-open recovery probes",
  ],

  content: [
    {
      type: "text",
      content:
        "MISSION: The Radio Atlas forecast service calls a propagation-model API for every request. This morning the model started timing out after its full 2-second limit. Nothing crashed, yet within a minute every worker in the forecast service was stuck waiting on it, requests that never needed the model queued behind them, and the struggling API kept receiving the same flood that had knocked it over. This module teaches the circuit breaker: how it stops that spiral, and how it decides when to let traffic back in.",
    },
    {
      type: "text",
      content:
        "1. The problem a breaker solves. A timeout limits how long one call waits; it does not stop the next caller from making the same doomed call. When a dependency is down, every request still pays the full timeout, holds a worker or connection while it waits, and adds load to the service that is failing. Slow failure spreads: the caller runs out of capacity, and its own callers start timing out. A circuit breaker sits in front of the dependency and remembers recent outcomes. Once failures show the dependency is unhealthy, it rejects calls immediately, without touching the dependency. That is failing fast: the caller gets an answer in a millisecond instead of two seconds, keeps its capacity for work that can succeed, and the dependency gets room to recover.",
    },
    {
      type: "text",
      content:
        "2. Three states and their transitions. CLOSED is normal operation: calls pass through and consecutive failures are counted; a success resets the count to zero. When the count reaches the threshold (3 in this module), the breaker moves to OPEN. OPEN rejects every call without calling the dependency, for a cooldown period (30 seconds here). When the cooldown expires, the breaker does not close; it moves to HALF-OPEN. HALF-OPEN admits a single probe request. If the probe succeeds, the breaker closes and the failure count resets. If it fails, the breaker reopens and the cooldown starts again. Every transition has a condition you can test: threshold reached, cooldown elapsed, probe succeeded, probe failed.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Cooldown expiry does not prove recovery. It only means enough time has passed to ask again. The dependency may still be down, or up but fragile. Only a real request that succeeds is evidence, which is why the breaker probes instead of closing when the timer runs out.",
    },
    {
      type: "text",
      content:
        "3. A worked example. Threshold 3, cooldown 30 s. At t = 0 the third consecutive call to the propagation model times out: the breaker opens. From t = 0 to t = 30, suppose 400 requests arrive; all 400 are rejected in about a millisecond each and the model receives zero calls. At t = 30 the cooldown expires. The next request becomes the probe. The probe times out, so the breaker reopens and the cooldown restarts: the next chance is t = 60. At t = 60 a new probe succeeds. The breaker closes, the failure count returns to 0, and normal traffic flows. Over the whole outage the model saw 5 calls: 3 that opened the breaker and 2 probes.",
    },
    {
      type: "text",
      content:
        "4. Why half-open admits only one probe. Suppose the breaker let everyone through once the cooldown expired. Every caller that queued or retried during the outage arrives at once, against a dependency that has just restarted with cold caches and empty connection pools. That surge can knock it straight back down, the breaker reopens, and the cycle repeats: the system flaps between open and closed instead of recovering. Half-open turns recovery into a controlled experiment: risk one request, learn from it, then decide. Callers that arrive while the probe is in flight are rejected, not queued. Guaranteeing exactly one probe when many callers arrive in the same instant is a concurrency problem of its own; The Half-Open Stampede: Recovery Is a Workload of Its Own reproduces that race and has you fix it. The example below makes the recovery decisions for one caller at a time.",
    },
    {
      type: "code",
      language: "python",
      code: `import time

from breaker import CircuitBreaker  # the counting core from The Proving Grounds


class RecoveringBreaker(CircuitBreaker):
    """Adds recovery decisions to the counting breaker.

    One caller at a time: this version does not limit concurrent probes.
    """

    def __init__(self, threshold: int = 3, cooldown: float = 30.0,
                 clock=time.monotonic):
        super().__init__(threshold)
        self.cooldown = cooldown
        self.clock = clock              # injected, so tests control time
        self.opened_at = 0.0

    def allow_request(self) -> bool:
        """Decide whether this call may reach the dependency."""
        if self.state == "open":
            if self.clock() - self.opened_at < self.cooldown:
                return False            # fail fast: no downstream call
            self.state = "half-open"    # cooldown over; recovery not yet proven
        return True                     # closed, or the half-open probe

    def record_failure(self) -> None:
        if self.state == "half-open":
            self.state = "open"         # the probe failed: reopen
            self.opened_at = self.clock()   # and restart the cooldown
            return
        super().record_failure()
        if self.state == "open":
            self.opened_at = self.clock()

    # record_success() is inherited: close and reset failures to 0.`,
      explanation:
        "RecoveringBreaker extends the CircuitBreaker you build in The Proving Grounds: the same state, failures and threshold attributes, and the same record_failure() and record_success() contract. It adds the recovery decisions. allow_request() fails fast while the cooldown runs and moves to half-open when it expires, without closing. A failed probe reopens the breaker and restarts the cooldown from the current time; a successful one closes it through the inherited record_success(), which resets failures to 0. The clock is injected so tests can control time. As its docstring says, nothing here stops two simultaneous callers from both probing.",
    },
    {
      type: "text",
      content:
        "5. Classifying failures. A breaker measures the health of a dependency, so only outcomes that say something about that health should move it. Timeouts, refused connections and server errors (HTTP 5xx) count as failures. A 404, a validation error or another client error means the dependency answered correctly about a bad request; counting it would let one malformed input open the breaker for everyone. Some responses need a decision per dependency: 429 Too Many Requests is a client error by status code but a sign of overload, and many teams count it. A CircuitOpen rejection never counts, because the dependency was not called.",
    },
    {
      type: "code",
      language: "python",
      code: `from recovering import RecoveringBreaker


class CircuitOpen(Exception):
    """Raised instead of calling the dependency."""


# Failures that mean the dependency is unhealthy. A 404 or a bad request does not.
HEALTH_FAILURES = (TimeoutError, ConnectionError)


def call_through(breaker: RecoveringBreaker, operation):
    if not breaker.allow_request():
        raise CircuitOpen("propagation model unavailable; failing fast")
    try:
        result = operation()
    except HEALTH_FAILURES:
        breaker.record_failure()
        raise                           # the caller still sees the error
    breaker.record_success()            # other errors propagate, unrecorded
    return result`,
      explanation:
        "call_through() is the only path to the dependency. It asks the breaker first and raises CircuitOpen without calling. HEALTH_FAILURES are recorded as failures and re-raised, so the caller still sees the error. Any other exception, such as a ValueError for a bad station code, propagates without changing the breaker. Only a returned result counts as a success.",
    },
    {
      type: "text",
      content:
        "6. Retries and breakers do different jobs. A retry repeats one request, betting that a brief, transient failure (a dropped packet, a failover) will clear within a second or two. A breaker watches many requests and reacts to sustained failure, refusing work until a probe shows recovery. They combine: retry inside the breaker, so every attempt goes through allow_request() and its failure counts, and never retry a CircuitOpen, which is a decision, not a transient error. Without a breaker, retries multiply load on a dependency that is already failing; Don't Multiply the Damage: Retry Budgets, Request Coalescing, and Adaptive Limits counts that amplification later on the trail.",
    },
    {
      type: "text",
      content:
        "7. Testing recovery deterministically. Recovery is about time and about calls that do not happen, so assert both. Replace time with a fake clock you advance by hand: a test can sit at t = 29.9 and t = 30.0 without waiting. Replace the dependency with a fake that counts its calls and fails until told otherwise. Then assert on the downstream call count, not just the exception the caller saw: a breaker that raises CircuitOpen after calling the dependency anyway would pass an exception-only test. Each test below reproduces one transition from the worked example.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

from calling import CircuitOpen, call_through
from recovering import RecoveringBreaker


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


class Dependency:
    """Counts calls and times out until told it is healthy."""

    def __init__(self):
        self.calls = 0
        self.healthy = False

    def __call__(self):
        self.calls += 1
        if not self.healthy:
            raise TimeoutError("propagation model did not answer")
        return "forecast"


def open_breaker(clock, dependency):
    breaker = RecoveringBreaker(threshold=3, cooldown=30, clock=clock)
    for _ in range(3):
        with pytest.raises(TimeoutError):
            call_through(breaker, dependency)
    assert breaker.state == "open"
    return breaker


def test_open_breaker_fails_fast_without_calling():
    clock, dependency = FakeClock(), Dependency()
    breaker = open_breaker(clock, dependency)
    for _ in range(10):
        with pytest.raises(CircuitOpen):
            call_through(breaker, dependency)
    assert dependency.calls == 3            # the 10 rejected calls never left


def test_failed_probe_reopens_and_restarts_the_cooldown():
    clock, dependency = FakeClock(), Dependency()
    breaker = open_breaker(clock, dependency)

    clock.now = 29.9                        # just before the cooldown ends
    with pytest.raises(CircuitOpen):
        call_through(breaker, dependency)
    assert dependency.calls == 3

    clock.now = 30.0                        # cooldown over: one probe
    with pytest.raises(TimeoutError):
        call_through(breaker, dependency)
    assert dependency.calls == 4
    assert breaker.state == "open"          # failed probe: reopened

    clock.now = 59.9                        # the cooldown restarted at 30.0
    with pytest.raises(CircuitOpen):
        call_through(breaker, dependency)
    assert dependency.calls == 4


def test_successful_probe_closes_and_resets():
    clock, dependency = FakeClock(), Dependency()
    breaker = open_breaker(clock, dependency)

    clock.now = 30.0
    dependency.healthy = True
    assert call_through(breaker, dependency) == "forecast"
    assert (breaker.state, breaker.failures) == ("closed", 0)
    assert call_through(breaker, dependency) == "forecast"  # normal traffic
    assert dependency.calls == 5


def test_client_errors_do_not_open_the_breaker():
    breaker = RecoveringBreaker(threshold=3, cooldown=30, clock=FakeClock())

    def bad_request():
        raise ValueError("unknown station code")

    for _ in range(5):
        with pytest.raises(ValueError):
            call_through(breaker, bad_request)
    assert (breaker.state, breaker.failures) == ("closed", 0)`,
      explanation:
        "The fake clock makes the cooldown boundary exact: 29.9 s rejects, 30.0 s probes. dependency.calls proves fail-fast (still 3 after ten rejected requests), proves that a failed probe restarts the cooldown (still 4 at 59.9 s), and proves that recovery restores normal traffic (5 after the probe and one more call). The last test checks classification: five bad requests leave the breaker closed. The tests never sleep, so they run in milliseconds and give the same result every time. Remove the cooldown restart from record_failure() and the second test fails; count every exception as a failure and the last one does.",
    },
    {
      type: "text",
      content:
        "8. Debrief. A breaker opens because consecutive failures show the dependency is unhealthy, and while open it protects both sides: the caller keeps its capacity and the dependency gets room to recover. Cooldown expiry only makes the breaker willing to ask again. A single probe tests recovery without flooding the dependency, and its outcome decides whether to close or reopen. Only health failures move the breaker, and retries belong inside it, never around a CircuitOpen. Tests control time and the dependency, and assert what actually reached it.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Recovery is a decision based on evidence, not a timer. Fail fast while a dependency is unhealthy, test its recovery with a bounded probe, and prove the behavior with a controlled clock and a count of the calls that actually reached it.",
    },
  ],

  simulationId: "sim-circuit-breaker",
  quizId: "quiz-circuit-breaker",
  codingChallengeId: "challenge-circuit-breaker",

  tags: ["reliability", "failure-recovery"],
  published: true,
});

export const circuitBreakerSimulation =
  SimulationSchema.parse({
    id: "sim-circuit-breaker",
    title: "Circuit Breaker State Machine",
    description: "Observe failure and recovery.",
    category: "reliability",
    initialState: "closed",
    learningObjective:
      "Understand controlled dependency recovery.",

    steps: [
      {
        id: "step-1",
        title: "Dependency failure",
        description: "Failures exceed the threshold.",
        systemState: "open",
        metrics: { failures: 3, rejected: 0 },
        explanation:
          "The circuit opens to protect the dependency.",
      },
      {
        id: "step-2",
        title: "Recovery probe",
        description: "The recovery timeout expires.",
        systemState: "half-open",
        metrics: { failures: 3, probes: 1 },
        explanation:
          "One request tests dependency health.",
      },
      {
        id: "step-3",
        title: "Successful recovery",
        description: "The probe succeeds.",
        systemState: "closed",
        metrics: { failures: 0, probes: 1 },
        explanation:
          "Normal request processing resumes.",
      },
    ],
  });

export const circuitBreakerQuiz = QuizSchema.parse({
  id: "quiz-circuit-breaker",
  title: "Recovery Knowledge Check",
  description: "Test your circuit breaker knowledge.",
  passingScore: 80,

  questions: [
    {
      id: "q1",
      type: "single-choice",
      prompt:
        "What should happen during half-open recovery?",
      options: [
        {
          id: "a",
          text: "Immediately restore all traffic",
        },
        {
          id: "b",
          text: "Allow a limited recovery probe",
        },
        {
          id: "c",
          text: "Permanently reject all requests",
        },
      ],
      correctAnswer: "b",
      explanation:
        "Limited probes prevent a recovery traffic surge.",
      points: 10,
    },
  ],
});

export const circuitBreakerChallenge =
  CodingChallengeSchema.parse({
    id: "challenge-circuit-breaker",
    title: "Build a Circuit Breaker",
    description:
      "Implement the failure-counting core of a circuit breaker state machine.",
    difficulty: "intermediate",
    language: "python",
    pythonVersion: "3.12",

    starterCode: `class CircuitBreaker:
    def __init__(self, threshold: int = 3):
        self.threshold = threshold
        self.failures = 0
        self.state = "closed"

    def record_failure(self) -> None:
        """Count a consecutive failure. Open the breaker at the threshold."""
        pass

    def record_success(self) -> None:
        """Reset the consecutive failure count and close the breaker."""
        pass`,

    instructions:
      "Implement record_failure() and record_success(). The breaker starts closed with zero failures. Each call to record_failure() counts one consecutive failure; when failures reaches threshold, set state to \"open\". record_success() resets failures to 0 and sets state to \"closed\". Keep the attribute names state, failures, and threshold, and do not change the method signatures.",

    expectedFunction: "CircuitBreaker.record_failure",

    timeLimitSeconds: 5,
    memoryLimitMb: 128,

    tests: [
      {
        id: "test-threshold",
        name: "Opens at the threshold",
        description: "Three consecutive failures open the breaker.",
        visibility: "public",
        testId: "circuit_breaker_threshold",
        points: 10,
      },
      {
        id: "test-below-threshold",
        name: "Stays closed below the threshold",
        description: "Two failures leave the breaker closed.",
        visibility: "public",
        testId: "circuit_breaker_stays_closed",
        points: 10,
      },
      {
        id: "test-success-resets",
        name: "Success resets the count",
        description:
          "A success resets failures, so earlier failures don't count toward the threshold.",
        visibility: "public",
        testId: "circuit_breaker_success_resets",
        points: 10,
      },
      {
        id: "test-custom-threshold",
        name: "Respects a custom threshold",
        description: "A breaker with threshold=5 opens on the fifth failure, not before.",
        visibility: "hidden",
        testId: "circuit_breaker_custom_threshold",
        points: 10,
      },
    ],

    tags: ["state-machine", "reliability"],
  });
