import { QuizSchema } from "../../schemas/quiz";

/** Issue 338: two questions moved from the Service Boundaries quiz, four added. */
export const optimisticConcurrencyQuiz = QuizSchema.parse({
  id: "quiz-optimistic-concurrency",
  title: "Optimistic Concurrency Knowledge Check",
  description:
    "Six questions on lost updates, conditional writes, affected rows, locks, conflicts and concurrency tests.",
  passingScore: 75,
  questions: [
    {
      id: "occ-zero-rows",
      type: "single-choice",
      prompt:
        "`UPDATE accounts SET balance = 500, version = version + 1 WHERE id = 42 AND version = 3` updates zero rows. What does that mean?",
      options: [
        { id: "a", text: "The database failed and the update should be retried as is" },
        { id: "b", text: "Account 42 is no longer at version 3, or it does not exist" },
        { id: "c", text: "The update succeeded but the row count is not reported" },
      ],
      correctAnswer: "b",
      explanation:
        "Someone changed it first (409 Conflict) or it is missing (404). Retrying with the same stale version can never succeed.",
    },
    {
      id: "occ-check-then-write",
      type: "single-choice",
      prompt:
        "A handler runs `SELECT version`, compares it with expected_version in Python, and then runs `UPDATE ... WHERE id = ?`. What is wrong?",
      options: [
        { id: "a", text: "Nothing, as long as both statements are fast" },
        {
          id: "b",
          text: "Two writers can both pass the check before either writes, so one still overwrites the other",
        },
        { id: "c", text: "The SELECT locks the row until the UPDATE, so other writers deadlock" },
      ],
      correctAnswer: "b",
      explanation:
        "The check and the write must be one statement: put the version condition in the UPDATE's WHERE clause and read the affected-row count.",
    },
    {
      id: "occ-locks",
      type: "true-false",
      prompt: "Optimistic concurrency control means the database never locks and writers never wait.",
      correctAnswer: false,
      explanation:
        "The database still locks to apply each conditional UPDATE, and a writer can wait for another's commit. OCC avoids holding locks across the time between reading and writing.",
    },
    {
      id: "occ-locked-error",
      type: "single-choice",
      prompt:
        "A conditional write fails with `sqlite3.OperationalError: database is locked`. How should the API report it?",
      options: [
        { id: "a", text: "409 Conflict, because another writer is involved" },
        {
          id: "b",
          text: "As a temporary failure such as 503, because the version condition was never evaluated",
        },
        { id: "c", text: "404 Not Found, because the row could not be read" },
      ],
      correctAnswer: "b",
      explanation:
        "A lock timeout is an operational failure, not a version conflict. Let it propagate from the write and report it as temporarily unavailable.",
    },
    {
      id: "occ-when",
      type: "single-choice",
      prompt: "When is optimistic concurrency control the best fit?",
      options: [
        { id: "a", text: "When conflicting writes are relatively uncommon" },
        { id: "b", text: "When every request updates the same hot counter" },
        { id: "c", text: "When the database has no transactions" },
      ],
      correctAnswer: "a",
      explanation:
        "With rare conflicts nobody waits for locks across think time. Under high contention, retries pile up and locking or atomic updates such as balance = balance - 10 work better.",
    },
    {
      id: "occ-tests",
      type: "multiple-choice",
      prompt:
        "A test calls the update twice with the same expected version and checks that the second call conflicts. Which statements are true?",
      options: [
        { id: "a", text: "It proves the conflict decision and the stored result" },
        { id: "b", text: "It proves the version check and the write are atomic" },
        {
          id: "c",
          text: "Proving atomicity needs concurrent writers on independent connections to a real database",
        },
        { id: "d", text: "One shared connection across all the test's threads is the best way to run it" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "A sequential test passes even for SELECT-then-UPDATE code. Concurrent writers, each with its own connection, released together, exercise the race.",
    },
  ],
});
