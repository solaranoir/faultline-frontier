import { QuizSchema } from "../../schemas/quiz";

export const vanishingCheckpointQuiz = QuizSchema.parse({
  id: "quiz-vanishing-checkpoint-01",
  title: "Durable Progress Knowledge Check",
  description:
    "Seven questions on fencing, monotonic reads, offset commits, checkpoints, batches, and shutdown.",
  passingScore: 80,
  questions: [
    {
      id: "offset-106",
      type: "single-choice",
      prompt:
        "Your consumer processes messages concurrently. Offsets 100 to 103 and 105 are finished; 104 is still running. Which offset is safe to commit?",
      options: [
        { id: "a", text: "106, because 105 is finished" },
        { id: "b", text: "104, the first unfinished offset" },
        { id: "c", text: "Nothing until every in-flight message finishes" },
      ],
      correctAnswer: "b",
      explanation:
        "Committing 104 marks everything below it as consumed. 105 may be replayed after a crash, so its handler must be idempotent.",
    },
    {
      id: "checkpoint-first",
      type: "single-choice",
      prompt:
        "A worker advances its checkpoint, then crashes before the business update commits. What happens on restart?",
      options: [
        { id: "a", text: "The event is processed twice" },
        { id: "b", text: "The event is skipped and never processed" },
        { id: "c", text: "The restart detects the gap and replays the event" },
      ],
      correctAnswer: "b",
      explanation: "The checkpoint claims work that never became durable, so the restart begins after it.",
    },
    {
      id: "fencing-sql",
      type: "true-false",
      prompt:
        "With UPDATE ... WHERE fencing_token < ?, a former leader holding token 104 cannot overwrite a row already written with token 105.",
      correctAnswer: true,
      explanation: "The check and the write are one statement, so the storage rejects the stale leader atomically.",
    },
    {
      id: "monotonic",
      type: "single-choice",
      prompt:
        "A session has seen forecast version 12. Its next request can only reach a replica at version 10. Which responses keep monotonic reads?",
      options: [
        { id: "a", text: "Return version 10, since it is the only replica available" },
        { id: "b", text: "Wait for the replica to catch up, route elsewhere, or report that the guarantee cannot be met" },
        { id: "c", text: "Reset the session's high-water version to 10" },
      ],
      correctAnswer: "b",
      explanation: "Monotonic reads means never moving backward through state the client has already seen.",
    },
    {
      id: "batch",
      type: "multiple-choice",
      prompt:
        "A worker writes 100 records in batches of 25 and crashes at record 60. Which statements are true?",
      options: [
        { id: "a", text: "With per-batch transactions, records 51 to 60 roll back together" },
        { id: "b", text: "itertools.batched() makes each batch atomic" },
        { id: "c", text: "The restart must not repeat the effects of the 50 committed records" },
        { id: "d", text: "Per-record transactions would leave 59 records durable" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation: "batched() only groups items; the transaction boundary decides what survives a crash.",
    },
    {
      id: "rebalance",
      type: "single-choice",
      prompt:
        "Consumer A pauses mid-message, its partition moves to B, and B finishes the message. A then resumes. What stops A's result from overwriting B's?",
      options: [
        { id: "a", text: "Kafka stops A from running once it loses the partition" },
        { id: "b", text: "A write check on the group generation, or deduplication in the effect's transaction" },
        { id: "c", text: "A shorter session timeout" },
      ],
      correctAnswer: "b",
      explanation:
        "The broker can refuse A's offset commit, but only your storage can refuse A's business write.",
    },
    {
      id: "shutdown",
      type: "multiple-choice",
      prompt: "Which statements about stopping asyncio queue workers are true?",
      options: [
        { id: "a", text: "After Queue.shutdown() (3.13+), put() raises QueueShutDown" },
        { id: "b", text: "shutdown(immediate=True) guarantees every queued item is processed" },
        { id: "c", text: "On Python 3.12, one sentinel per worker after the real work is a portable protocol" },
        { id: "d", text: "task.cancel() returns only after the task's cleanup has finished" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "immediate=True discards queued items, and cancel() only requests cancellation: await the task to know it has stopped.",
    },
  ],
});
