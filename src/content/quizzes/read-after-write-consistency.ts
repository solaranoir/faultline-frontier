import { QuizSchema } from "../../schemas/quiz";

/** Issue 325: one question kept (reworded) from Out of Time, five added. */
export const readAfterWriteConsistencyQuiz = QuizSchema.parse({
  id: "quiz-read-after-write-consistency",
  title: "Read-After-Write Knowledge Check",
  description: "Six questions on replica lag, consistency guarantees, read-your-writes and how to test them.",
  passingScore: 75,
  questions: [
    {
      id: "replica-lag",
      type: "single-choice",
      prompt: "POST /profile returned 200, and the next GET /profile shows the old value. What is the most likely cause?",
      options: [
        { id: "a", text: "The write was lost" },
        { id: "b", text: "The read went to a replica that hadn't applied the write yet" },
        { id: "c", text: "The database ignored the transaction" },
      ],
      correctAnswer: "b",
      explanation: "The write is durable on the primary; asynchronous replication means a replica can serve the older value for a while.",
    },
    {
      id: "guarantees",
      type: "single-choice",
      prompt: "Which guarantee says \"a session always sees its own writes, though others may briefly see older data\"?",
      options: [
        { id: "a", text: "Strong (linearizable) reads" },
        { id: "b", text: "Read-your-writes" },
        { id: "c", text: "Eventual consistency" },
      ],
      correctAnswer: "b",
      explanation:
        "Read-your-writes is a session guarantee. Strong reads see everyone's completed writes; eventual consistency only promises convergence.",
    },
    {
      id: "version-tracking",
      type: "single-choice",
      prompt: "A session wrote version 7 of a key. The replica has version 6. Where should the session's next read go?",
      options: [
        { id: "a", text: "The replica: version 6 is close enough" },
        { id: "b", text: "The primary, until the replica has at least version 7" },
        { id: "c", text: "Either, chosen at random" },
      ],
      correctAnswer: "b",
      explanation: "Comparing versions tells the session exactly when the replica is safe to read; until then, the primary is.",
    },
    {
      id: "accidental-pass",
      type: "multiple-choice",
      prompt: "Which changes stop a profile-update test from passing without the update working?",
      options: [
        { id: "a", text: "Assert the POST's status code before reading" },
        { id: "b", text: "Write a value that can't already be stored, such as one with a random suffix" },
        { id: "c", text: "Check the GET's status code as well as its body" },
        { id: "d", text: "Increase the polling timeout" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "Each closes a way to pass by accident. A longer timeout only makes a broken test slower.",
    },
    {
      id: "bounded-polling",
      type: "single-choice",
      prompt: "How should a test check a value that the system only promises to make visible eventually?",
      options: [
        { id: "a", text: "sleep(5) and then read once" },
        { id: "b", text: "Poll the normal read path until it matches, with a bounded timeout" },
        { id: "c", text: "Read directly from the primary database in the test" },
      ],
      correctAnswer: "b",
      explanation:
        "Bounded polling is fast when things work and fails clearly when they don't. Reading from the primary would bypass the path users actually take.",
    },
    {
      id: "polling-hides",
      type: "true-false",
      prompt: "A test for read-your-writes should poll for a second or two, in case replication is slow.",
      correctAnswer: false,
      explanation:
        "Read-your-writes is immediate for the writer. Polling would let the test pass once replication catches up, hiding exactly the violation it should catch.",
    },
  ],
});
