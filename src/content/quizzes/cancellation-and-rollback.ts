import { QuizSchema } from "../../schemas/quiz";

/** Issue 322: one question moved from Accepting Work Isn't Finishing It, five added. */
export const cancellationAndRollbackQuiz = QuizSchema.parse({
  id: "quiz-cancellation-and-rollback",
  title: "Cancellation, Commit and Rollback Knowledge Check",
  description:
    "Six questions on what cancellation can undo, CancelledError, transaction boundaries and idempotent retries.",
  passingScore: 75,
  questions: [
    {
      id: "cancellation-rollback",
      type: "single-choice",
      prompt:
        "A client cancels its request after the server's database transaction has committed. What happens to the write?",
      options: [
        { id: "a", text: "It is rolled back automatically" },
        {
          id: "b",
          text: "It stands; cancelling the caller cannot undo committed work",
        },
        { id: "c", text: "It is retried by the database" },
      ],
      correctAnswer: "b",
      explanation:
        "Cancellation is not rollback. Committed effects remain, so retries must be idempotent.",
    },
    {
      id: "ambiguous-outcome",
      type: "multiple-choice",
      prompt:
        "The client cancels after sending the request. Which states could the operation be in?",
      options: [
        { id: "a", text: "Sent, but not yet started by the server" },
        { id: "b", text: "Started, but not committed" },
        { id: "c", text: "Committed, with the reply not yet received" },
        { id: "d", text: "Never sent" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation:
        "Once the request is sent, the client can't tell how far it got. That ambiguity is why the retry must be safe to repeat.",
    },
    {
      id: "cancelled-error-base",
      type: "single-choice",
      prompt:
        "A transfer's rollback is in an except Exception: block. What happens when the task is cancelled mid-transfer?",
      options: [
        {
          id: "a",
          text: "The rollback runs, because CancelledError is an Exception",
        },
        {
          id: "b",
          text: "The rollback does not run: CancelledError derives from BaseException, so except Exception misses it",
        },
        { id: "c", text: "The task ignores the cancellation" },
      ],
      correctAnswer: "b",
      explanation:
        "Since Python 3.8 CancelledError is a BaseException. Put cleanup in finally, or catch BaseException and re-raise.",
    },
    {
      id: "rollback-placement",
      type: "single-choice",
      prompt:
        "Where does commit() belong in an async transaction context manager?",
      options: [
        {
          id: "a",
          text: "Inside the try whose handler rolls back, so a failed commit is rolled back",
        },
        {
          id: "b",
          text: "After that try, so a cancellation during commit is never followed by rollback(), with the connection released in an outer finally",
        },
        { id: "c", text: "In the finally block, so it always runs" },
      ],
      correctAnswer: "b",
      explanation:
        "Once commit has started the server may have applied it, so rolling back is wrong. Committing in finally would commit after an error.",
    },
    {
      id: "idempotent-retry",
      type: "single-choice",
      prompt: "How do you make the retry after a cancelled transfer safe?",
      options: [
        { id: "a", text: "Wait longer before retrying" },
        {
          id: "b",
          text: "Send the same client-chosen request id on every attempt, and record it in the same transaction as the debit",
        },
        {
          id: "c",
          text: "Record the request id in a separate transaction after the debit commits",
        },
      ],
      correctAnswer: "b",
      explanation:
        "The id and the effect commit together or not at all. Recording the id separately reopens the gap.",
    },
    {
      id: "fake-vs-integration",
      type: "single-choice",
      prompt:
        "What can a test against a real database connection show that a fake cannot?",
      options: [
        {
          id: "a",
          text: "That your code calls rollback() before commit and never after it",
        },
        {
          id: "b",
          text: "That the server actually rolls back an uncommitted transaction when the client disappears, and how the driver behaves mid-protocol",
        },
        { id: "c", text: "Nothing; fakes are always enough" },
      ],
      correctAnswer: "b",
      explanation:
        "Fakes prove your code's decisions quickly. Only the real server proves the boundary itself.",
    },
  ],
});
