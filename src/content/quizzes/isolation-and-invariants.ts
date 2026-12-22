import { QuizSchema } from "../../schemas/quiz";

/** Atomicity Has Boundaries: Database Isolation and Business Invariants (issue 329). Questions anomaly and invariant come from the original Atomicity Has Boundaries quiz. */
export const isolationAndInvariantsQuiz = QuizSchema.parse({
  id: "quiz-isolation-and-invariants",
  title: "Isolation and Invariants Knowledge Check",
  description:
    "Six questions on read anomalies, lost updates, isolation levels across databases, and testing invariants.",
  passingScore: 75,
  questions: [
    {
      id: "anomaly",
      type: "single-choice",
      prompt:
        "A report runs SELECT count(*) FROM orders WHERE status = 'open' twice in one transaction and gets 12, then 13, because another transaction inserted an open order. Which anomaly is this?",
      options: [
        { id: "a", text: "Dirty read" },
        { id: "b", text: "Non-repeatable read" },
        { id: "c", text: "Phantom read" },
      ],
      correctAnswer: "c",
      explanation:
        "The set of matching rows changed. A non-repeatable read is the same row returning a different value; a dirty read sees uncommitted data.",
    },
    {
      id: "invariant",
      type: "single-choice",
      prompt:
        "Two $80 withdrawals run concurrently against a $100 balance and both transactions commit. What should the test assert?",
      options: [
        { id: "a", text: "That both transactions committed without errors" },
        { id: "b", text: "That the total paid out plus the remaining balance equals what was deposited" },
        { id: "c", text: "That the final balance is not negative" },
      ],
      correctAnswer: "b",
      explanation:
        "Test the business invariant, and record payouts so it can be measured. A lost update can leave a plausible, non-negative balance (20) after paying out $160.",
    },
    {
      id: "read-vs-write",
      type: "single-choice",
      prompt:
        "A team switches PostgreSQL from READ COMMITTED to REPEATABLE READ to fix withdrawals that pay out twice. Their code reads the balance, checks it in Python, then writes the new value. What happens now?",
      options: [
        { id: "a", text: "Nothing changes: REPEATABLE READ only affects what a transaction reads" },
        { id: "b", text: "The second writer fails with a serialization error that the application must retry" },
        { id: "c", text: "Both withdrawals still succeed, but the report numbers become consistent" },
      ],
      correctAnswer: "b",
      explanation:
        "In PostgreSQL, REPEATABLE READ refuses to update a row that a concurrent transaction changed after the snapshot was taken, with SQLSTATE 40001. The code must catch it and retry. On MySQL's REPEATABLE READ the same code would still lose the update.",
    },
    {
      id: "database-specific",
      type: "multiple-choice",
      prompt:
        "Which statements are true?",
      options: [
        { id: "a", text: "PostgreSQL never allows dirty reads, even at READ UNCOMMITTED" },
        { id: "b", text: "SQLite allows only one writer at a time" },
        { id: "c", text: "Python's sqlite3 module opens a transaction automatically before every SELECT" },
        { id: "d", text: "MySQL InnoDB defaults to REPEATABLE READ" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "In its default mode Python's sqlite3 begins a transaction implicitly only before INSERT, UPDATE, DELETE and REPLACE, so two SELECTs are two snapshots unless you BEGIN explicitly.",
    },
    {
      id: "validation",
      type: "single-choice",
      prompt:
        "withdraw(conn, 1, True) succeeds and pays out $1. Why?",
      options: [
        { id: "a", text: "SQLite converts True to 1 when binding parameters, and the validation checked only isinstance(amount, int)" },
        { id: "b", text: "The conditional UPDATE ignores the amount's type" },
        { id: "c", text: "True is a float in Python" },
      ],
      correctAnswer: "a",
      explanation:
        "bool is a subclass of int, so isinstance(True, int) is True. Reject bool explicitly before checking for int.",
    },
    {
      id: "forced-interleaving",
      type: "true-false",
      prompt:
        "A concurrency test that starts two threads and asserts exactly one withdrawal succeeded proves the check and the write are atomic, as long as it passes every time it is run.",
      correctAnswer: false,
      explanation:
        "A broken read-then-write can pass for a long time if the threads rarely interleave badly. Force the bad interleaving, for example by pausing each worker after its read until the other has read too.",
    },
  ],
});
