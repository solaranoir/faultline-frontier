import { QuizSchema } from "../../schemas/quiz";

/**
 * Issue 338: the lab's quiz. Its seven original questions moved to the five
 * new lessons' quizzes; these six cover the combined endpoint. Same id.
 */
export const serviceBoundariesQuiz = QuizSchema.parse({
  id: "quiz-service-boundaries-01",
  title: "Observation Correction Service Knowledge Check",
  description:
    "Six questions on the correction endpoint's contract, its conditional write, event logging and the tests that prove it.",
  passingScore: 80,
  questions: [
    {
      id: "lab-status-mapping",
      type: "single-choice",
      prompt:
        "A correction's conditional UPDATE matches zero rows, and the follow-up SELECT finds observation 42 at version 5. What does the endpoint return?",
      options: [
        { id: "a", text: "200, because the observation exists" },
        { id: "b", text: "409 with current_version 5, having written nothing" },
        { id: "c", text: "404, because no row was updated" },
      ],
      correctAnswer: "b",
      explanation:
        "The record exists at another version, so the stale write is refused and the client is told what to re-read. 404 is for a record that doesn't exist.",
    },
    {
      id: "lab-validation",
      type: "multiple-choice",
      prompt:
        "Which request bodies should get 422 before any database work? The contract is signal_db from -200 to 50 and expected_version an integer of at least 1.",
      options: [
        { id: "a", text: "{\"signal_db\": 60, \"expected_version\": 3}" },
        { id: "b", text: "{\"signal_db\": -12, \"expected_version\": true}" },
        { id: "c", text: "{\"signal_db\": -12, \"expected_version\": 3, \"note\": \"re-read\"}" },
        { id: "d", text: "{\"signal_db\": \"-12\", \"expected_version\": 3}" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "Out of range, a bool for a version and a string for a number are all invalid. An unknown extra field is ignored.",
    },
    {
      id: "lab-event-order",
      type: "single-choice",
      prompt: "When should the endpoint log the observation.corrected event?",
      options: [
        { id: "a", text: "Before the UPDATE, so the attempt is recorded" },
        { id: "b", text: "After the transaction commits, with the new version" },
        { id: "c", text: "Only when the request fails" },
      ],
      correctAnswer: "b",
      explanation:
        "A success event logged before the write would remain even if the write then failed or conflicted.",
    },
    {
      id: "lab-locked",
      type: "single-choice",
      prompt:
        "The write fails with `sqlite3.OperationalError: database is locked`. Which response is right?",
      options: [
        { id: "a", text: "409, because another writer holds the lock" },
        { id: "b", text: "503 with no database message, after rolling back" },
        { id: "c", text: "500 with the exception message, so the client can report it" },
      ],
      correctAnswer: "b",
      explanation:
        "The version condition was never evaluated, so it isn't a conflict. Report a temporary failure and keep details in the logs.",
    },
    {
      id: "lab-correlation",
      type: "true-false",
      prompt: "Because every event carries the request's correlation ID, the service has distributed tracing.",
      correctAnswer: false,
      explanation:
        "A correlation ID joins log lines. Tracing records spans with durations and parents, propagated with traceparent.",
    },
    {
      id: "lab-tests",
      type: "multiple-choice",
      prompt: "Which tests are central for the correction endpoint?",
      options: [
        { id: "a", text: "Two corrections from the same version: one 200, one 409, and the first value stays" },
        { id: "b", text: "Several requests on independent connections to one database file, released together, with exactly one success" },
        { id: "c", text: "Running the concurrent test against an in-memory dict instead of a database, to make it faster" },
        { id: "d", text: "Each successful correction increases the version by exactly one" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "A dict has no atomic conditional write, so it can't show whether the database prevents lost updates.",
    },
  ],
});
