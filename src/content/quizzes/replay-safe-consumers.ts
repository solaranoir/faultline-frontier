import { QuizSchema } from "../../schemas/quiz";

/** The Echo That Arrived Twice: Replay-Safe Consumers (issue 329). Question replay comes from the original Atomicity Has Boundaries quiz. */
export const replaySafeConsumersQuiz = QuizSchema.parse({
  id: "quiz-replay-safe-consumers",
  title: "Replay-Safe Consumers Knowledge Check",
  description:
    "Six questions on event and business identity, targeted duplicate detection, acknowledgement timing and retention.",
  passingScore: 75,
  questions: [
    {
      id: "replay",
      type: "multiple-choice",
      prompt:
        "Which make a consumer replay-safe?",
      options: [
        { id: "a", text: "Insert the event_id into a unique-keyed table in the same transaction as the effect" },
        { id: "b", text: "A business-level unique constraint, such as one count per observation" },
        { id: "c", text: "Checking the processed table in one transaction and applying the effect in another" },
        { id: "d", text: "Asking the broker to deliver each message only once" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Marker and effect must commit together. A check in a separate transaction reopens the race, and brokers can't promise exactly-once effects.",
    },
    {
      id: "broad-catch",
      type: "single-choice",
      prompt:
        "A consumer wraps its inserts in try/except sqlite3.IntegrityError and returns \"duplicate\" in the except block. What is the risk?",
      options: [
        { id: "a", text: "None: IntegrityError is only raised for duplicates" },
        { id: "b", text: "A malformed event that breaks another constraint is acknowledged as a duplicate and lost" },
        { id: "c", text: "Duplicates will be applied twice" },
      ],
      correctAnswer: "b",
      explanation:
        "IntegrityError covers NOT NULL, CHECK, foreign keys and unique keys alike. Detect duplicates specifically, with ON CONFLICT DO NOTHING and the row count.",
    },
    {
      id: "identities",
      type: "single-choice",
      prompt:
        "Events e1 and e9 both describe observation 1. Which key stops the observation from being counted twice?",
      options: [
        { id: "a", text: "The primary key on processed_events.event_id" },
        { id: "b", text: "The primary key on counted_observations.observation_id" },
        { id: "c", text: "The broker's message id" },
      ],
      correctAnswer: "b",
      explanation:
        "The event ids differ, so event-id deduplication sees two new events. Only the business identity recognizes the same work.",
    },
    {
      id: "ack-timing",
      type: "single-choice",
      prompt:
        "When should a consumer acknowledge a message?",
      options: [
        { id: "a", text: "As soon as it is received, so the broker doesn't redeliver it" },
        { id: "b", text: "Inside the transaction, just before COMMIT" },
        { id: "c", text: "After the transaction that applied it has committed" },
      ],
      correctAnswer: "c",
      explanation:
        "Acknowledging earlier can lose the message if the consumer crashes or the commit fails. A crash after commit and before the ack only causes a redelivery, which the marker absorbs.",
    },
    {
      id: "retention",
      type: "true-false",
      prompt:
        "Once processed_events markers are pruned after their retention period, a very late replay of an old event will be counted again.",
      correctAnswer: false,
      explanation:
        "Not if the business identity is kept: counted_observations is the permanent record, and it still recognizes the observation. Markers only need to outlive the redelivery and replay window.",
    },
    {
      id: "outside-effects",
      type: "single-choice",
      prompt:
        "The consumer also emails the station's owner when an observation is counted. A crash after the email and before the commit causes a redelivery. What happens?",
      options: [
        { id: "a", text: "The rollback unsends the email" },
        { id: "b", text: "The email is sent again, because the local transaction can't cover it" },
        { id: "c", text: "The marker prevents the second email" },
      ],
      correctAnswer: "b",
      explanation:
        "Effects outside the database aren't rolled back. Give the call an idempotency key the other side honours, or record it in an outbox and send it after the commit.",
    },
  ],
});
