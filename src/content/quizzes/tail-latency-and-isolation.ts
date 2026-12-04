import { QuizSchema } from "../../schemas/quiz";

export const tailLatencyAndIsolationQuiz = QuizSchema.parse({
  id: "quiz-tail-latency-and-isolation-01",
  title: "Tail Latency and Isolation Knowledge Check",
  description:
    "Seven questions on hedged requests, bulkheads, failure detection, asyncio.wait, Protocol, and virtual clocks.",
  passingScore: 80,
  questions: [
    {
      id: "hedge-vs-retry",
      type: "single-choice",
      prompt: "How does a hedged request differ from a retry?",
      options: [
        { id: "a", text: "A hedge is sent when the first request is slow, without waiting for it to fail" },
        { id: "b", text: "A hedge is only sent after an error" },
        { id: "c", text: "A hedge goes to the same replica" },
      ],
      correctAnswer: "a",
      explanation: "Hedging targets tail latency; the first success wins and the other request is cancelled.",
    },
    {
      id: "hedge-safety",
      type: "multiple-choice",
      prompt: "Which are good rules for hedging?",
      options: [
        { id: "a", text: "Only hedge idempotent operations" },
        { id: "b", text: "Cap hedges with a budget" },
        { id: "c", text: "Hedge payments to make them faster" },
        { id: "d", text: "Trigger hedges at a latency percentile such as p95" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation: "A hedge runs the operation twice and adds load, so restrict and budget it.",
    },
    {
      id: "bulkhead",
      type: "single-choice",
      prompt: "What does a bulkhead protect against that a circuit breaker does not?",
      options: [
        { id: "a", text: "A healthy but slow dependency consuming all shared workers" },
        { id: "b", text: "Calling a dependency that is returning errors" },
        { id: "c", text: "Network partitions" },
      ],
      correctAnswer: "a",
      explanation: "Breakers react to unhealthy dependencies; bulkheads cap how much capacity any one can take.",
    },
    {
      id: "heartbeat",
      type: "true-false",
      prompt: "After 15 seconds without a heartbeat, it is safe to give the worker's partition to another worker without fencing.",
      correctAnswer: false,
      explanation:
        "The worker may only be paused. Reassignment needs a lease and a fencing token so its late writes are rejected.",
    },
    {
      id: "wait",
      type: "single-choice",
      prompt: "asyncio.wait(tasks, return_when=FIRST_COMPLETED) returns. Which statement is true?",
      options: [
        { id: "a", text: "The pending tasks have been cancelled" },
        { id: "b", text: "The done task may have raised; check task.exception()" },
        { id: "c", text: "wait() raises the first exception" },
      ],
      correctAnswer: "b",
      explanation: "wait() neither cancels nor raises. Inspect done tasks, then cancel and await pending ones.",
    },
    {
      id: "protocol",
      type: "single-choice",
      prompt: "How does a class satisfy a typing.Protocol?",
      options: [
        { id: "a", text: "By inheriting from it" },
        { id: "b", text: "By having methods with compatible signatures" },
        { id: "c", text: "By registering with abc.register()" },
      ],
      correctAnswer: "b",
      explanation: "Protocols are structural; a type checker compares shapes.",
    },
    {
      id: "fake-clock",
      type: "single-choice",
      prompt: "Code uses an injected FakeClock for deadlines but calls asyncio.sleep(5) between polls. What happens in the test?",
      options: [
        { id: "a", text: "The sleeps finish instantly" },
        { id: "b", text: "Each sleep still takes 5 real seconds" },
        { id: "c", text: "asyncio raises because the clocks disagree" },
      ],
      correctAnswer: "b",
      explanation: "A fake clock does not control the event loop. Inject the sleep function too.",
    },
  ],
});
