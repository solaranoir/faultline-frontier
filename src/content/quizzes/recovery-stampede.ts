import { QuizSchema } from "../../schemas/quiz";

export const recoveryStampedeQuiz = QuizSchema.parse({
  id: "quiz-recovery-stampede-01",
  title: "Recovery Knowledge Check",
  description:
    "Seven questions on half-open probes, deadline budgets, failure detection, reconciliation, loop lag, to_thread, and StrEnum.",
  passingScore: 80,
  questions: [
    {
      id: "probes",
      type: "single-choice",
      prompt:
        "A breaker's recovery timeout expires while 20 requests are waiting. With a probe limit of one, what should happen?",
      options: [
        { id: "a", text: "All 20 are sent, since the breaker is half-open" },
        { id: "b", text: "One request probes; the other 19 are rejected immediately" },
        { id: "c", text: "The 20 requests queue behind a lock and are sent one at a time" },
      ],
      correctAnswer: "b",
      explanation:
        "Sending all 20 is the stampede. Queueing them sends all 20 anyway, just later.",
    },
    {
      id: "probe-fails",
      type: "single-choice",
      prompt: "The half-open probe fails. What happens next?",
      options: [
        { id: "a", text: "The breaker reopens and the recovery timeout starts again" },
        { id: "b", text: "The breaker lets the next caller probe immediately" },
        { id: "c", text: "The breaker closes and counts the failure" },
      ],
      correctAnswer: "a",
      explanation: "A failed probe is evidence the dependency is still unhealthy.",
    },
    {
      id: "budget",
      type: "single-choice",
      prompt:
        "A request has 200 ms of its deadline left. A retry usually takes 500 ms. What should the service do?",
      options: [
        { id: "a", text: "Retry with a 500 ms timeout" },
        { id: "b", text: "Fail now instead of starting a retry that cannot finish" },
        { id: "c", text: "Retry twice with 250 ms each" },
      ],
      correctAnswer: "b",
      explanation: "Work that cannot finish within the caller's deadline only adds load.",
    },
    {
      id: "detector",
      type: "true-false",
      prompt:
        "A worker that normally heartbeats every 400 ms should be marked failed after 300 ms of silence.",
      correctAnswer: false,
      explanation:
        "That is a false positive. Judge silence against the worker's own usual interval and a documented threshold.",
    },
    {
      id: "reconcile",
      type: "multiple-choice",
      prompt: "Two replicas accepted different values at the same version during a partition. A good reconciliation policy...",
      options: [
        { id: "a", text: "Picks the same winner no matter which replica runs the merge" },
        { id: "b", text: "Records the discarded value in an audit trail" },
        { id: "c", text: "Relies on each server's wall-clock timestamp" },
        { id: "d", text: "Is written down and tested" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation: "Wall clocks drift between servers, so timestamps make a fragile tiebreaker.",
    },
    {
      id: "to-thread",
      type: "multiple-choice",
      prompt: "Which statements about asyncio.to_thread() are true?",
      options: [
        { id: "a", text: "The worker thread sees the caller's contextvars values" },
        { id: "b", text: "Values the thread sets in a ContextVar flow back to the caller" },
        { id: "c", text: "Cancelling the awaiting task stops the thread immediately" },
        { id: "d", text: "It keeps the event loop responsive during blocking I/O" },
      ],
      correctAnswers: ["a", "d"],
      explanation:
        "The context is copied in, not synchronized back, and the thread runs to completion even after cancellation.",
    },
    {
      id: "strenum",
      type: "single-choice",
      prompt: "BreakerStatus is a StrEnum. What prevents an illegal CLOSED → HALF_OPEN transition?",
      options: [
        { id: "a", text: "The enum rejects it automatically" },
        { id: "b", text: "Only an explicit transition table that your code checks" },
        { id: "c", text: "Python's type checker at runtime" },
      ],
      correctAnswer: "b",
      explanation: "Enums name and validate states; transition rules are your code's job.",
    },
  ],
});
