import { QuizSchema } from "../../schemas/quiz";

export const sagasAndClockSkewQuiz = QuizSchema.parse({
  id: "quiz-sagas-and-clock-skew-01",
  title: "Sagas and Clock Skew Knowledge Check",
  description:
    "Seven questions on sagas, compensation, clocks, property-based testing, typing, and mocking.",
  passingScore: 80,
  questions: [
    {
      id: "saga-order",
      type: "single-choice",
      prompt:
        "A saga reserves inventory, charges payment, and schedules shipment. Shipment fails. What runs next?",
      options: [
        { id: "a", text: "Refund payment, then release inventory" },
        { id: "b", text: "Release inventory, then refund payment" },
        { id: "c", text: "A database rollback across all three services" },
      ],
      correctAnswer: "a",
      explanation:
        "Compensations run for completed steps in reverse order. There is no cross-service rollback.",
    },
    {
      id: "compensation",
      type: "true-false",
      prompt: "A compensating action restores the system to exactly the state before the saga started.",
      correctAnswer: false,
      explanation:
        "A refund does not erase the charge; both remain on record. Compensation reaches an acceptable business state, not the original one.",
    },
    {
      id: "monotonic",
      type: "single-choice",
      prompt: "Which clock should a request handler use to enforce a 2-second local deadline?",
      options: [
        { id: "a", text: "time.time()" },
        { id: "b", text: "time.monotonic()" },
        { id: "c", text: "datetime.now(timezone.utc)" },
      ],
      correctAnswer: "b",
      explanation:
        "The monotonic clock never jumps backwards when NTP adjusts wall time. Use wall time only to record when things happened.",
    },
    {
      id: "causality",
      type: "single-choice",
      prompt:
        "Service B's response is stamped 50 ms earlier than service A's request. What is the most likely explanation?",
      options: [
        { id: "a", text: "B processed the request before it was sent" },
        { id: "b", text: "The two servers' clocks are skewed" },
        { id: "c", text: "The network reordered the packets" },
      ],
      correctAnswer: "b",
      explanation:
        "Wall clocks on different machines disagree. Use logical clocks or sequence numbers for causal order.",
    },
    {
      id: "property",
      type: "single-choice",
      prompt: "Which is a good property for a token-bucket rate limiter?",
      options: [
        { id: "a", text: "After five requests, exactly five tokens are gone" },
        { id: "b", text: "Tokens stay between 0 and capacity after every operation" },
        { id: "c", text: "The bucket refills in under a second" },
      ],
      correctAnswer: "b",
      explanation:
        "A property is an invariant that must hold for any generated sequence of operations, not one scenario.",
    },
    {
      id: "typing",
      type: "multiple-choice",
      prompt: "Which statements are true?",
      options: [
        { id: "a", text: "ParamSpec lets a type checker see the wrapped function's parameters through a decorator" },
        { id: "b", text: "A TypedDict rejects a missing key at runtime" },
        { id: "c", text: "A TypedDict value is a plain dict at runtime" },
        { id: "d", text: "TypedDict is the right tool for validating untrusted JSON" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "TypedDict is static typing only. Validate untrusted payloads at runtime with Pydantic.",
    },
    {
      id: "patch-where",
      type: "single-choice",
      prompt:
        "service.py does from external_api import fetch_data. Which patch target makes get_observations() use the mock?",
      options: [
        { id: "a", text: "patch(\"external_api.fetch_data\")" },
        { id: "b", text: "patch(\"service.fetch_data\")" },
        { id: "c", text: "Either; they refer to the same function" },
      ],
      correctAnswer: "b",
      explanation:
        "The import created a separate name in service. Patch the name where the code under test looks it up.",
    },
  ],
});
