import type { LabDefinition } from "../../schemas/lab";

// Pilot 7.4 (ticket 90, P4-06-03): the vertical slice. The model's
// assumptions are in docs/design/phase4-models.md ("Atomic idempotency").

/** Every response in the first half-second is lost: the first commit lands, its answer never does. */
const loseFirstResponse = {
  id: "lose-first-response",
  type: "response-loss",
  target: "response-path",
  atMs: 0,
  durationMs: 500,
  params: { percent: 100 },
};

export const phantomPostLab: LabDefinition = {
  id: "phantom-post",
  lessonSlug: "duplicate-writes",
  version: 1,
  title: "The Phantom POST",
  summary:
    "A field station posts an observation every 2 seconds. The database commits it, but the answer can be lost on the way back, so the station times out and retries with the same idempotency key. A lost answer never undoes a commit. Keep every observation to exactly one row.",
  model: { id: "phantom-post", version: 1 },
  seed: 7,
  durationMs: 30_000,
  initialControls: {
    protection: "none",
    retryBudget: 2,
    clientTimeoutMs: 800,
    storeLatencyMs: 120,
    responseLoss: 20,
  },
  highlights: ["duplicateRows", "mismatchedReplays", "succeeded"],
  goals: [
    { id: "one-row-each", description: "No duplicate rows", metric: "duplicateRows", comparison: "<=", value: 0 },
    { id: "original-answers", description: "No answer names a different row", metric: "mismatchedReplays", comparison: "<=", value: 0 },
  ],
  assertions: [
    {
      kind: "safety",
      id: "at-most-one-row",
      description: "At most one committed row per logical operation",
      metric: "duplicateRows",
      comparison: "<=",
      value: 0,
      assumptions: [
        "One idempotency key per logical operation, reused on every retry.",
        "Rows are counted when the database commits; a lost answer never undoes a commit.",
        "This bounds rows per key. It is not a claim of exactly-once delivery.",
      ],
    },
    {
      kind: "safety",
      id: "original-outcome",
      description: "A retry is never told about a different row than the original",
      metric: "mismatchedReplays",
      comparison: "<=",
      value: 0,
      assumptions: ["Only answers the station is still waiting for count; answers to abandoned attempts are ignored."],
    },
    {
      kind: "liveness",
      id: "keeps-recording",
      description: "At least 10 observations are confirmed within 30 s",
      metric: "succeeded",
      comparison: ">=",
      value: 10,
      withinMs: 30_000,
      assumptions: [
        "The station starts an observation every 2 s, so 15 start in 30 s.",
        "Protection must not stop progress: a confirmed retry counts as one observation.",
      ],
    },
  ],
  scenarios: [
    {
      id: "baseline",
      role: "baseline",
      label: "Healthy network",
      description: "No lost answers and no protection. Every attempt is answered, so nothing is retried and every observation gets one row.",
      controls: { protection: "none", responseLoss: 0 },
    },
    {
      id: "lost-first-answer",
      role: "failure",
      label: "Lose the first answer, unprotected",
      description: "The first commit lands but its answer is lost. The station retries with the same key, and without protection the retry inserts a second row.",
      controls: { protection: "none", responseLoss: 0 },
      faults: [loseFirstResponse],
    },
    {
      id: "unique-key",
      role: "mitigation",
      label: "Lose the first answer, unique key",
      description: "The same lost answer, with a unique constraint on the key. The retry finds the original row and gets its answer back.",
      controls: { protection: "unique-key", responseLoss: 0 },
      faults: [loseFirstResponse],
    },
  ],
  experiments: [
    "Load “Lose the first answer, unprotected” and run it. The first observation commits, its answer is lost, and the retry writes a second row.",
    "Load “Lose the first answer, unique key”. The retry gets the original row back, and the run report shows every check passing.",
    "Back at the defaults, one answer in five is lost. Try “Check for the key, then insert”: it holds while commits are quick.",
    "Now raise the normal commit time above the client timeout. Two attempts for the same key are in flight together, both check, both see nothing, and both insert. Only the unique key stays at one row.",
  ],
};
