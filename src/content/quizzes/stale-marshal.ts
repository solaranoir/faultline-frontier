import {
  QuizSchema
} from "../../schemas";

export const staleMarshalQuiz = QuizSchema.parse({
  id: "quiz-stale-marshal",
  title: "Marshal's Knowledge Check",
  description: "Six questions about distributed failure modes and intermediate Python tools.",
  passingScore: 80,
  questions: [
    { id: "idempotency", type: "single-choice", prompt: "Two service instances receive the same request key simultaneously. What most directly prevents duplicate committed effects?", options: [{ id: "a", text: "A Python set in each instance" }, { id: "b", text: "A shared unique constraint enforced with the business operation in one transaction" }, { id: "c", text: "A longer HTTP timeout" }], correctAnswer: "b", explanation: "The uniqueness guarantee must be shared, durable, and atomic with the effect.", points: 10 },
    { id: "cancellation", type: "single-choice", prompt: "A client times out after a database commit but before the response. What is the safest retry behavior?", options: [{ id: "a", text: "Repeat the write without checking" }, { id: "b", text: "Assume the transaction rolled back" }, { id: "c", text: "Look up the durable operation result by idempotency key" }], correctAnswer: "c", explanation: "Cancellation or timeout does not prove that a committed side effect was undone.", points: 10 },
    { id: "fencing", type: "single-choice", prompt: "A holds token 7. B commits token 8. A resumes and writes with token 7. What should fenced storage do?", options: [{ id: "a", text: "Reject A's write as stale" }, { id: "b", text: "Accept A because it started first" }, { id: "c", text: "Reset the stored token to 7" }], correctAnswer: "a", explanation: "The atomic store rejects a token lower than its highest accepted token.", points: 10 },
    { id: "taskgroup", type: "true-false", prompt: "If a TaskGroup child raises an ordinary unhandled exception, the group normally cancels its remaining child tasks.", correctAnswer: true, explanation: "TaskGroup cancels remaining tasks, waits for them, and raises an ExceptionGroup.", points: 10 },
    { id: "contextvar", type: "multiple-choice", prompt: "Which practices are appropriate when using ContextVar for request IDs?", options: [{ id: "a", text: "Set the request ID at the request boundary" }, { id: "b", text: "Reset the ContextVar token in finally" }, { id: "c", text: "Assume it automatically crosses process boundaries" }, { id: "d", text: "Test concurrent requests for ID isolation" }], correctAnswers: ["a", "b", "d"], explanation: "ContextVar isolates async context in a process, but does not automatically cross process boundaries.", points: 10 },
    { id: "dataclass", type: "true-false", prompt: "Using a frozen dataclass and replace() makes a shared database write atomic.", correctAnswer: false, explanation: "Immutable objects simplify reasoning, but database atomicity still requires transactional or compare-and-swap guarantees.", points: 10 },
  ],
});

