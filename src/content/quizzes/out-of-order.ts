import { QuizSchema } from "../../schemas/quiz";

/** The Out-of-Order Outpost (issue 41), revised for issue 330. */
export const outOfOrderQuiz = QuizSchema.parse({
  id: "quiz-out-of-order-01",
  title: "Event Ordering Knowledge Check",
  description:
    "Six questions on version guards, equal versions, concurrent writes, recording message IDs, stale messages, and quarantine.",
  passingScore: 80,
  questions: [
    {
      id: "guard",
      type: "single-choice",
      prompt:
        "Events for one account arrive as versions 3, 1, 2. What should the stored state be?",
      options: [
        { id: "a", text: "Version 2, the last to arrive" },
        { id: "b", text: "Version 3, the newest" },
        { id: "c", text: "Version 1, the first created" },
      ],
      correctAnswer: "b",
      explanation:
        "For replacement-state events, apply an event only if its version is newer than the stored one.",
    },
    {
      id: "atomic",
      type: "true-false",
      prompt:
        "With several consumers, reading the stored version and then writing if the event is newer is safe, as long as both happen in Python quickly.",
      correctAnswer: false,
      explanation:
        "Two consumers can both read the old version. Make the check part of the write: an upsert whose DO UPDATE has WHERE excluded.version > stored version.",
    },
    {
      id: "crash",
      type: "single-choice",
      prompt:
        "Where should a consumer record the IDs of messages it has processed?",
      options: [
        { id: "a", text: "In memory, cleared on restart" },
        { id: "b", text: "In the database, after the business transaction commits" },
        { id: "c", text: "In the same transaction as the business change" },
      ],
      correctAnswer: "c",
      explanation:
        "Then a crash after the commit leaves the ID recorded, and a rollback removes both.",
    },
    {
      id: "poison",
      type: "multiple-choice",
      prompt:
        "Which deliveries should be quarantined rather than retried?",
      options: [
        { id: "a", text: "A body that is not valid JSON" },
        { id: "b", text: "An event whose version is a string" },
        { id: "c", text: "A database lock timeout" },
        { id: "d", text: "An event older than the stored version" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Malformed and schema-invalid messages never succeed. A timeout is transient, and an old version is simply stale: handled and recorded, not quarantined.",
    },
    {
      id: "equal",
      type: "single-choice",
      prompt:
        "Account A is stored at version 5, active. A message with version 5, frozen, arrives. What should happen?",
      options: [
        { id: "a", text: "Apply it: it is as new as the stored row" },
        { id: "b", text: "Leave the row unchanged and report the message as stale" },
        { id: "c", text: "Quarantine it as malformed" },
      ],
      correctAnswer: "b",
      explanation:
        "Equal is not newer. It is a redelivery or two events claiming one version, and the first stored row stays.",
    },
    {
      id: "stale-recorded",
      type: "true-false",
      prompt:
        "A stale message changes nothing, so there is no need to record its message ID.",
      correctAnswer: false,
      explanation:
        "'Stale' is an outcome. Recording it in the same transaction makes a redelivery a cheap duplicate and keeps the processed table a complete account of every message.",
    },
  ],
});
