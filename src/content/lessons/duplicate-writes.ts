import { LessonSchema } from "../../schemas/lesson";

export const duplicateWritesLesson = LessonSchema.parse({
  id: "lesson-duplicate-writes",
  slug: "duplicate-writes",
  title: "Duplicate Writes: The Phantom POST",
  summary:
    "A timeout can hide a successful commit. Use idempotency keys and atomic constraints so retries never double the effect.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 25,
  codingChallengeId: "challenge-warmup-dedupe",
  learningObjectives: [
    "Explain why a client timeout does not prove the server did nothing",
    "Identify the race in check-then-insert deduplication",
    "Use a unique constraint so the database enforces idempotency atomically",
    "Return the original outcome to a genuine duplicate request",
  ],
  content: [
    {
      type: "text",
      content:
        "Frontier scenario: a field station POSTs a signal observation. The database commits the row, but the HTTP response is lost on the way back. The client sees a timeout and retries. Without protection, the observation is now stored twice.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A timeout is ambiguous. The request may have failed, succeeded, or still be running. Retry-safe APIs must assume any of the three.",
    },
    {
      type: "text",
      content:
        "The client generates a stable idempotency key once per logical operation and sends it with every retry. The server uses that key to recognize repeats.",
    },
    {
      type: "code",
      language: "python",
      code: `# UNSAFE: two concurrent requests can both pass the check
def record_observation(db, key: str, signal_db: int):
    if db.fetch_one("SELECT 1 FROM observations WHERE idempotency_key = %s", key):
        return "duplicate"
    db.execute(
        "INSERT INTO observations (idempotency_key, signal_db) VALUES (%s, %s)",
        key, signal_db,
    )
    return "created"`,
      explanation:
        "Between the SELECT and the INSERT, another request with the same key can do the same SELECT. Both see nothing, both insert.",
    },
    {
      type: "code",
      language: "sql",
      code: `-- Requires: UNIQUE (idempotency_key)
INSERT INTO observations (idempotency_key, signal_db)
VALUES ('request-abc', -12)
ON CONFLICT (idempotency_key) DO NOTHING
RETURNING id;`,
      explanation:
        "The unique index makes the database the single arbiter. If RETURNING yields no row, this request is a duplicate.",
    },
    {
      type: "text",
      content:
        "Returning a consistent response: when a duplicate is detected, look up the stored outcome for that key and return it, so the client receives the same answer it would have received the first time. Store the response alongside the key in the same transaction as the business effect.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Test it: fire 20 concurrent requests with the same idempotency key against a real database, then assert exactly one row exists and all 20 responses agree.",
    },
  ],
  simulationId: "sim-duplicate-writes",
  quizId: "quiz-duplicate-writes",
  tags: ["idempotency", "retries", "database", "race-conditions"],
  published: true,
});
