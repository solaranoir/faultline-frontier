import { QuizSchema } from "../../schemas/quiz";

export const snapshotSmugglerQuiz = QuizSchema.parse({
  id: "quiz-snapshot-smuggler-01",
  title: "CDC and Concurrency Knowledge Check",
  description: "Six questions on snapshot handoffs, tombstones, optimistic writes, model-based tests, and to_thread.",
  passingScore: 80,
  questions: [
    {
      id: "handoff",
      type: "single-choice",
      prompt: "When should a CDC consumer start reading the change stream?",
      options: [
        { id: "a", text: "After the snapshot has fully loaded" },
        { id: "b", text: "Before the snapshot starts, with every write version-guarded" },
        { id: "c", text: "Only once the source stops changing" },
      ],
      correctAnswer: "b",
      explanation: "Changes made during the snapshot must not fall into a gap, and older snapshot rows must not overwrite them.",
    },
    {
      id: "tombstone",
      type: "true-false",
      prompt: "On a delete event, removing the record from the projection is enough.",
      correctAnswer: false,
      explanation: "Keep a tombstone with the delete's version, or an older update arriving later will recreate the record.",
    },
    {
      id: "occ",
      type: "single-choice",
      prompt:
        "Two workers read version 7 and both run UPDATE ... SET version = 8 WHERE id = 'A' AND version = 7. What happens?",
      options: [
        { id: "a", text: "Both succeed; the second overwrites the first" },
        { id: "b", text: "One changes one row; the other changes zero rows and must re-read" },
        { id: "c", text: "Both fail" },
      ],
      correctAnswer: "b",
      explanation: "The version check makes the write conditional, and rowcount reports the conflict.",
    },
    {
      id: "conflict",
      type: "single-choice",
      prompt: "A conditional write fails because another writer stored a newer row. What should the event handler do?",
      options: [
        { id: "a", text: "Report the event as applied" },
        { id: "b", text: "Report the event as stale without checking" },
        { id: "c", text: "Read the record again and apply the version rule again" },
      ],
      correctAnswer: "c",
      explanation: "The other writer may have stored an older or a newer version. Only a fresh read can tell.",
    },
    {
      id: "model",
      type: "multiple-choice",
      prompt: "What makes a good reference model for model-based testing?",
      options: [
        { id: "a", text: "It is simple enough to be obviously correct" },
        { id: "b", text: "It encodes the documented rules, including retries and deletes" },
        { id: "c", text: "It reuses the production code to save effort" },
        { id: "d", text: "It is compared with the system's durable state after random sequences" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation: "A model that shares the production code shares its bugs.",
    },
    {
      id: "to-thread",
      type: "single-choice",
      prompt: "You cancel a task awaiting asyncio.to_thread(blocking_call). What happens to blocking_call?",
      options: [
        { id: "a", text: "It is interrupted immediately" },
        { id: "b", text: "It keeps running in its thread until it returns" },
        { id: "c", text: "It is rolled back" },
      ],
      correctAnswer: "b",
      explanation: "Only the await is cancelled. Give the blocking client its own timeout.",
    },
  ],
});
