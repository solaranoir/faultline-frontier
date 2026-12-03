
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
  estimatedMinutes: 15,

  learningObjectives: [
    "Explain circuit breaker states",
    "Identify unsafe recovery behavior",
    "Test half-open recovery probes",
  ],

  content: [
    {
      type: "text",
      content:
        "Circuit breakers prevent repeated calls to unhealthy dependencies.",
    },
    {
      type: "code",
      language: "python",
      code: `if breaker.is_open:
    raise ServiceUnavailable()`,
      explanation:
        "Open breakers reject requests before calling the dependency.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Half-open recovery should limit concurrent probes.",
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
