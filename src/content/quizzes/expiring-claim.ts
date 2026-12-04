import { QuizSchema } from "../../schemas/quiz";

export const expiringClaimQuiz = QuizSchema.parse({
  id: "quiz-expiring-claim-01",
  title: "Leases and Retries Knowledge Check",
  description:
    "Seven questions on renewal, clock skew, expiry boundaries, transaction retries, deadlocks, and cleanup.",
  passingScore: 80,
  questions: [
    {
      id: "renewal-fails",
      type: "single-choice",
      prompt: "A worker's lease renewal is refused halfway through a long job. What should it do?",
      options: [
        { id: "a", text: "Finish the job quickly, then release the lease" },
        { id: "b", text: "Stop the job: it no longer owns the resource" },
        { id: "c", text: "Retry the renewal until it succeeds" },
      ],
      correctAnswer: "b",
      explanation:
        "Stopping is still best effort, so the storage must also reject its fencing token.",
    },
    {
      id: "skew",
      type: "single-choice",
      prompt:
        "Tokens from one issuer are rejected as issued in the future because its clock runs 30 s ahead. What is the right response?",
      options: [
        { id: "a", text: "Raise the leeway to 60 seconds" },
        { id: "b", text: "Keep the small leeway, reject the tokens, and fix the issuer's clock" },
        { id: "c", text: "Stop checking the issued-at time" },
      ],
      correctAnswer: "b",
      explanation: "Leeway is a security bound; widening it lengthens every credential's life.",
    },
    {
      id: "boundary",
      type: "true-false",
      prompt:
        "If expiry is exclusive, a lease that expires at 10.000 s may be acquired by another worker at exactly 10.000 s.",
      correctAnswer: true,
      explanation: "Exclusive means expired at expires_at. Write the rule down and test 1 ms either side.",
    },
    {
      id: "retry",
      type: "multiple-choice",
      prompt: "A transaction fails with SQLSTATE 40001. When you retry it, you should...",
      options: [
        { id: "a", text: "Re-run the whole transaction, including its reads" },
        { id: "b", text: "Re-run only the statement that failed" },
        { id: "c", text: "Keep emails and payments out of it, for example in an outbox" },
        { id: "d", text: "Cap the attempts and add jittered backoff" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation: "The reads may return different values now, and external effects cannot roll back.",
    },
    {
      id: "deadlock",
      type: "single-choice",
      prompt: "Which change prevents the deadlock between two transfers that lock rows 1 and 2?",
      options: [
        { id: "a", text: "Always lock the lower row id first" },
        { id: "b", text: "Increase the lock timeout" },
        { id: "c", text: "Retry failed transactions immediately" },
      ],
      correctAnswer: "a",
      explanation: "A consistent order removes the cycle. Retries handle deadlocks; they do not prevent them.",
    },
    {
      id: "barrier",
      type: "single-choice",
      prompt: "Why wrap await barrier.wait() in asyncio.timeout() in a test?",
      options: [
        { id: "a", text: "Barriers are slow without a timeout" },
        { id: "b", text: "If a participant crashes before arriving, the others would wait forever" },
        { id: "c", text: "To make the barrier work across processes" },
      ],
      correctAnswer: "b",
      explanation: "The timeout turns a hung test run into a quick, clear failure.",
    },
    {
      id: "cleanup",
      type: "multiple-choice",
      prompt: "An @asynccontextmanager releases a pool connection in a finally block. When does the release run?",
      options: [
        { id: "a", text: "When the body finishes normally" },
        { id: "b", text: "When the body raises an exception" },
        { id: "c", text: "When the task is cancelled inside the body" },
        { id: "d", text: "Never, unless the caller calls release() too" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "Cancellation arrives as CancelledError at an await, so the finally clause still runs.",
    },
  ],
});
