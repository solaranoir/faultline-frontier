import { QuizSchema } from "../../schemas/quiz";

/** Rebuilding the Bridge: Expand-Contract Migrations and Rolling Deployment Compatibility (issue 343). */
export const rebuildingTheBridgeQuiz = QuizSchema.parse({
  id: "quiz-rebuilding-the-bridge",
  title: "Safe Migrations Knowledge Check",
  description:
    "Five questions on authoritative columns, legacy writers, gates, rollback and test limits.",
  passingScore: 80,
  questions: [
    {
      id: "migration",
      type: "single-choice",
      prompt:
        "During a column rename with expand-contract, when is it safe to drop the old column?",
      options: [
        { id: "a", text: "Right after adding the new column" },
        { id: "b", text: "Right after the backfill" },
        { id: "c", text: "After every application version that reads or writes it is retired" },
      ],
      correctAnswer: "c",
      explanation:
        "Old pods still use the old column until the rollout completes, and a rollback would need it too.",
    },
    {
      id: "legacy-update",
      type: "single-choice",
      prompt:
        "A backfill copied every row, then an old pod updated one row's old column. What does a NULL-only backfill do on its next run?",
      options: [
        { id: "a", text: "Copies that row again" },
        { id: "b", text: "Nothing: the new column isn't NULL, so the stale value stays" },
        { id: "c", text: "Raises an error" },
      ],
      correctAnswer: "b",
      explanation:
        "Compare the columns (IS NOT) instead, after the last legacy writer is retired.",
    },
    {
      id: "authoritative",
      type: "single-choice",
      prompt:
        "v1 writes only signal_db and is still running. Which column is authoritative?",
      options: [
        { id: "a", text: "signal_db" },
        { id: "b", text: "signal_strength_db" },
        { id: "c", text: "Whichever was written last" },
      ],
      correctAnswer: "a",
      explanation:
        "While a writer of only the old column runs, only the old column can hold the truth. New code reads it and writes both.",
    },
    {
      id: "rollback",
      type: "single-choice",
      prompt:
        "v4 writes only the new column. What must happen before rolling back to a version that reads signal_db?",
      options: [
        { id: "a", text: "Nothing" },
        { id: "b", text: "Copy the new column back into signal_db where they differ, and retire v4" },
        { id: "c", text: "Drop signal_strength_db" },
      ],
      correctAnswer: "b",
      explanation:
        "Otherwise the rolled-back version reads values from before v4's writes.",
    },
    {
      id: "sqlite",
      type: "true-false",
      prompt:
        "Compatibility tests on an in-memory SQLite database show how the migration behaves under production locking and replication.",
      correctAnswer: false,
      explanation:
        "They prove the matrix's logic. Locking, replication lag, long transactions and concurrent backfills need the real engine.",
    },
  ],
});
