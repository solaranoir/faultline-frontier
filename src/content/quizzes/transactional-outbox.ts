import { QuizSchema } from "../../schemas/quiz";

/** The Dispatch That Never Left: Transactional Outboxes (issue 329). Questions outbox-what and delivery come from the original Atomicity Has Boundaries quiz. */
export const transactionalOutboxQuiz = QuizSchema.parse({
  id: "quiz-transactional-outbox",
  title: "Transactional Outbox Knowledge Check",
  description:
    "Six questions on the dual write, the outbox, the publisher, and what at-least-once publication assumes.",
  passingScore: 75,
  questions: [
    {
      id: "outbox-what",
      type: "single-choice",
      prompt:
        "What problem does the transactional outbox solve?",
      options: [
        { id: "a", text: "A database change committing while its event is never published" },
        { id: "b", text: "Consumers receiving the same event twice" },
        { id: "c", text: "Events arriving at consumers out of order" },
      ],
      correctAnswer: "a",
      explanation:
        "The event row commits with the business change, so it can't be lost. Duplicates still happen, which is the consumer's job.",
    },
    {
      id: "delivery",
      type: "true-false",
      prompt:
        "If the publisher marks each event published only after the broker accepts it, the outbox gives exactly-once delivery.",
      correctAnswer: false,
      explanation:
        "A crash between send and mark resends the event. The outbox gives at-least-once delivery.",
    },
    {
      id: "publish-first",
      type: "single-choice",
      prompt:
        "A handler publishes the event first and commits the database change second, so no event can be lost. What can go wrong?",
      options: [
        { id: "a", text: "Nothing: publishing first is the safe order" },
        { id: "b", text: "The commit can fail after the event went out, announcing a change that doesn't exist" },
        { id: "c", text: "The broker rejects events for uncommitted data" },
      ],
      correctAnswer: "b",
      explanation:
        "Either order of a dual write can leave the two systems disagreeing. Only writing the event in the same transaction as the change removes the gap.",
    },
    {
      id: "event-id",
      type: "single-choice",
      prompt:
        "Where should an outbox event's id be generated?",
      options: [
        { id: "a", text: "In the publisher, just before each send, so every message is unique" },
        { id: "b", text: "When the outbox row is written, and stored with it" },
        { id: "c", text: "By the broker, when it accepts the message" },
      ],
      correctAnswer: "b",
      explanation:
        "A resend must carry the same id, or consumers can't recognize it as a repeat. Choose the id once and store it.",
    },
    {
      id: "assumptions",
      type: "multiple-choice",
      prompt:
        "Which are assumptions behind \"every committed event is eventually published at least once\"?",
      options: [
        { id: "a", text: "A publisher keeps running and retrying, and someone notices if it stops" },
        { id: "b", text: "The broker acknowledges only what it has stored durably" },
        { id: "c", text: "Each event is delivered to consumers exactly once" },
        { id: "d", text: "Outbox rows are not deleted before they are published" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "Exactly-once delivery is not an assumption of the pattern; duplicates are expected. The others must all hold for the guarantee to mean anything.",
    },
    {
      id: "two-publishers",
      type: "single-choice",
      prompt:
        "Two publisher processes poll the same outbox table without coordinating. What is the main risk?",
      options: [
        { id: "a", text: "Some events are never sent" },
        { id: "b", text: "Both send the same event, and a slow one can deliver an older event after a newer one" },
        { id: "c", text: "The outbox table becomes corrupted" },
      ],
      correctAnswer: "b",
      explanation:
        "Run one publisher with a lease, or let publishers claim rows (for example SELECT ... FOR UPDATE SKIP LOCKED), and keep consumers idempotent either way.",
    },
  ],
});
