import { QuizSchema } from "../../schemas/quiz";

/** The Missing Dispatch: Reorder Buffers and Sequence Gaps (issue 330). */
export const missingDispatchQuiz = QuizSchema.parse({
  id: "quiz-missing-dispatch",
  title: "The Missing Dispatch Knowledge Check",
  description:
    "Six questions on which streams need ordering, heap buffers, late copies and conflicts, capacity, gaps and checkpoints.",
  passingScore: 75,
  questions: [
    {
      id: "needs-order",
      type: "single-choice",
      prompt:
        "Which stream needs a reorder buffer rather than a version guard?",
      options: [
        { id: "a", text: "Account status updates that each carry the full current status and a version" },
        { id: "b", text: "Ledger entries whose running balance depends on every earlier entry" },
        { id: "c", text: "Delivery-van positions where only the latest matters" },
      ],
      correctAnswer: "b",
      explanation:
        "Replacement state needs only the newest version. A ledger's entries depend on each other, so they must be applied in order, and a gap must be waited for.",
    },
    {
      id: "heap",
      type: "single-choice",
      prompt:
        "A heap-based reorder buffer has received sequence numbers 1, 3, 4, and 5. What does it release?",
      options: [
        { id: "a", text: "1, 3, 4, 5" },
        { id: "b", text: "Only 1; 3 to 5 wait for 2" },
        { id: "c", text: "Nothing until all five arrive" },
      ],
      correctAnswer: "b",
      explanation:
        "It releases the next expected number and everything consecutive after it; 3 to 5 wait behind the gap at 2.",
    },
    {
      id: "late-copy",
      type: "true-false",
      prompt:
        "A heap buffer that pushes every delivery is safe from redelivery, because a late copy of entry 1 is simply popped again.",
      correctAnswer: false,
      explanation:
        "The buffer pops only while the top equals the next expected number. A late copy of 1 is smaller than everything and never equal to the next number, so it sits at the top and blocks the stream for good.",
    },
    {
      id: "conflict",
      type: "single-choice",
      prompt:
        "Entry 7 is waiting with deposit 20, and another entry 7 arrives with deposit 70. What should the buffer do?",
      options: [
        { id: "a", text: "Treat it as a duplicate and drop it" },
        { id: "b", text: "Replace the waiting entry with the newer one" },
        { id: "c", text: "Raise an error: two different events claim one sequence number" },
      ],
      correctAnswer: "c",
      explanation:
        "A duplicate has an equal payload. A different payload under the same number is a producer bug or corruption, and choosing either one silently could apply the wrong money.",
    },
    {
      id: "gap",
      type: "multiple-choice",
      prompt:
        "Entry 4 has been missing for longer than the gap timeout. Which responses are sound?",
      options: [
        { id: "a", text: "Alert, and fetch entry 4 from the producer's log or archive" },
        { id: "b", text: "Skip 4 automatically for every stream, so processing continues" },
        { id: "c", text: "Skip 4 only where the business accepts it, and record which entry and why" },
        { id: "d", text: "Restart the gap timer whenever another later entry arrives" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "Recovery from the source of truth comes first. Skipping is a business decision, safe for some streams and wrong for a ledger. Restarting the timer on every arrival would keep a busy stream from ever alerting.",
    },
    {
      id: "checkpoint",
      type: "single-choice",
      prompt:
        "After a restart, where should a reorder buffer start?",
      options: [
        { id: "a", text: "At sequence 1, to be safe" },
        { id: "b", text: "At the last number it had received in memory, plus one" },
        { id: "c", text: "At the last applied number stored with the effects in the database, plus one" },
      ],
      correctAnswer: "c",
      explanation:
        "Only the database survives a crash. Entries received but not applied are redelivered by the broker, and anything at or below the checkpoint is dropped as already released.",
    },
  ],
});
