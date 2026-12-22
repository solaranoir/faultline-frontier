import { QuizSchema } from "../../schemas/quiz";

/** Both Sides of the Boundary: The Radio Observation Relay, the issue 329 lab. Same ids as the original module; its old steps and questions moved to the six new lessons. */
export const outboxAndReplaySafetyQuiz = QuizSchema.parse({
  id: "quiz-outbox-and-replay-safety-01",
  title: "Observation Relay Knowledge Check",
  description:
    "Six questions on the relay as a whole: its two transaction boundaries, the gap between them, and how the lab proves it works.",
  passingScore: 80,
  questions: [
    {
      id: "lab-boundaries",
      type: "single-choice",
      prompt:
        "Which writes in the relay are atomic with each other?",
      options: [
        { id: "a", text: "The producer's observation and its outbox row, and separately the consumer's marker and tally" },
        { id: "b", text: "The producer's outbox row and the consumer's marker" },
        { id: "c", text: "Everything from the producer's insert to the consumer's tally" },
      ],
      correctAnswer: "a",
      explanation:
        "Each side has its own database and its own transaction. Nothing spans the gap between them; the outbox and the markers make that gap safe.",
    },
    {
      id: "lab-validation",
      type: "single-choice",
      prompt:
        "Where should receive_observation validate signal_db?",
      options: [
        { id: "a", text: "Before opening the transaction, so an invalid observation stores nothing" },
        { id: "b", text: "Inside the transaction, after the observation insert" },
        { id: "c", text: "In the consumer, when the event arrives" },
      ],
      correctAnswer: "a",
      explanation:
        "Validation that runs before any write can't leave a half-stored observation, and it keeps bad data out of the outbox.",
    },
    {
      id: "lab-crash",
      type: "single-choice",
      prompt:
        "The relay is killed after the broker accepted e2 and before marking it. What does the consumer see?",
      options: [
        { id: "a", text: "Nothing: e2 is lost" },
        { id: "b", text: "e2 twice, with the same event id" },
        { id: "c", text: "e2 once, with a new event id" },
      ],
      correctAnswer: "b",
      explanation:
        "The restarted relay sends the still-pending row again with its stored id, and the consumer's marker absorbs the repeat.",
    },
    {
      id: "lab-consumer-failure",
      type: "single-choice",
      prompt:
        "The consumer's tally write fails after it inserted the event marker. Why does the redelivery still count the observation?",
      options: [
        { id: "a", text: "The marker insert and the tally write were in one transaction, so the marker rolled back too" },
        { id: "b", text: "The broker skips the marker check on redelivery" },
        { id: "c", text: "The relay sends a new event id" },
      ],
      correctAnswer: "a",
      explanation:
        "If the marker survived without the effect, the redelivery would look like a duplicate and the observation would never be counted.",
    },
    {
      id: "lab-tests",
      type: "multiple-choice",
      prompt:
        "Which make the lab's failure tests deterministic?",
      options: [
        { id: "a", text: "A fake broker that refuses chosen send numbers" },
        { id: "b", text: "A connection that fails statements containing a given fragment" },
        { id: "c", text: "random.Random(329) for the seeded schedule" },
        { id: "d", text: "Sleeping until the broker restarts" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation:
        "Every failure happens at a known point, and the seeded schedule is the same on every run. Sleeping makes tests slow and still nondeterministic.",
    },
    {
      id: "lab-invariant",
      type: "single-choice",
      prompt:
        "Why do the tests compare station tallies with the observations recorded?",
      options: [
        { id: "a", text: "It checks the business outcome independently of the outbox, the relay and the markers" },
        { id: "b", text: "It is faster than checking the outbox" },
        { id: "c", text: "SQLite requires it" },
      ],
      correctAnswer: "a",
      explanation:
        "Each mechanism can look right on its own. The invariant proves that, together, every recorded observation was counted exactly once.",
    },
  ],
});
