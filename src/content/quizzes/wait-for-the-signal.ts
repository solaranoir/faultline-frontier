import { QuizSchema } from "../../schemas/quiz";

/** Wait for the Signal: Coordinating Tasks with asyncio.Condition (issue 334). */
export const waitForTheSignalQuiz = QuizSchema.parse({
  id: "quiz-wait-for-the-signal",
  title: "Wait for the Signal Knowledge Check",
  description:
    "Five questions on wait_for, identity-based state, test synchronization, cancellation and what a satisfied predicate promises.",
  passingScore: 80,
  questions: [
    {
      id: "condition",
      type: "single-choice",
      prompt:
        "Why should code use condition.wait_for(predicate) rather than a bare condition.wait()?",
      options: [
        { id: "a", text: "wait() does not release the lock" },
        { id: "b", text: "A wakeup only means the state changed; the predicate may still be false" },
        { id: "c", text: "wait_for() is faster" },
      ],
      correctAnswer: "b",
      explanation:
        "notify_all() wakes every waiter. Each must re-check whether the state it needs is actually true.",
    },
    {
      id: "identity",
      type: "single-choice",
      prompt:
        "A health board increments a counter on every healthy report. What goes wrong?",
      options: [
        { id: "a", text: "Nothing, if reports are frequent" },
        { id: "b", text: "One replica reporting twice can satisfy a quorum of two" },
        { id: "c", text: "The lock is held too long" },
      ],
      correctAnswer: "b",
      explanation:
        "Track which replicas are healthy, as a set of names, so repeats change nothing.",
    },
    {
      id: "sync",
      type: "single-choice",
      prompt:
        "How should a test confirm that waiters are blocked before it notifies them?",
      options: [
        { id: "a", text: "Call asyncio.sleep(0) a few times" },
        { id: "b", text: "Sleep for 100 ms" },
        { id: "c", text: "Wait on something the code makes true, such as a count of predicate checks made under the lock" },
      ],
      correctAnswer: "c",
      explanation:
        "sleep-based tests depend on scheduling details. Waiting for a fact the code establishes is deterministic.",
    },
    {
      id: "cancel",
      type: "true-false",
      prompt:
        "When a task waiting in condition.wait() is cancelled, its finally block runs with the lock held.",
      correctAnswer: true,
      explanation:
        "Condition.wait reacquires the lock before propagating the cancellation, so cleanup can safely update shared state.",
    },
    {
      id: "reserve",
      type: "true-false",
      prompt:
        "When wait_for_quorum returns, the replicas it reported are guaranteed to stay healthy until the caller uses them.",
      correctAnswer: false,
      explanation:
        "The predicate held when it was checked. Health can change the next moment; callers still handle failures.",
    },
  ],
});
