import { SimulationSchema } from "../../schemas/simulation";

/** Issue 338: the Two Clerks, One Ledger simulation's concurrency steps, expanded. */
export const optimisticConcurrencySimulation = SimulationSchema.parse({
  id: "sim-optimistic-concurrency",
  title: "Two Clerks, One Ledger",
  description:
    "Follow competing corrections to the same observation: a silent overwrite, the version check that stops it, a missing record, a locked database, and a clerk resolving the conflict.",
  category: "database",
  initialState:
    "Observation 42 has signal_db = -15 at version 3. Two clerks open it at the same time to correct it.",
  learningObjective:
    "See how a conditional write turns a lost update into a reported conflict, and why missing records and lock timeouts must be reported differently.",
  steps: [
    {
      id: "lost-update",
      title: "Incident: Last write wins",
      description:
        "Clerk A saves -12. Clerk B, still looking at the old value, saves -14 a moment later with a plain UPDATE ... WHERE id = 42.",
      systemState: "BROKEN: stored value -14; Clerk A's correction was silently overwritten.",
      metrics: { writes: 2, corrections_kept: 1, errors_reported: 0 },
      explanation:
        "Both writes succeeded, which is the problem: nothing noticed that B was working from a value that was no longer current.",
    },
    {
      id: "version-check",
      title: "Repair: Write only if still at version 3",
      description:
        "Both clerks send expected_version = 3. A's conditional UPDATE matches one row and moves the version to 4; B's matches zero rows.",
      systemState: "FIXED: A gets 200 (version 4); B gets 409 Conflict with current_version 4.",
      metrics: { rows_updated_a: 1, rows_updated_b: 0, status_b: 409 },
      explanation:
        "The version check and the write are one atomic statement, so exactly one writer from version 3 wins and the other is told.",
    },
    {
      id: "missing",
      title: "Case: The record that isn't there",
      description:
        "Clerk C corrects observation 77, which was deleted as a duplicate yesterday. The conditional UPDATE matches zero rows; the follow-up SELECT finds no row at all.",
      systemState: "CLASSIFIED: 404 Not Found, not 409; there is no version to re-read.",
      metrics: { rows_updated: 0, row_exists: 0, status: 404 },
      explanation:
        "Zero rows means refused, not why. Ask why only after the write, and tell missing apart from stale so the client knows whether re-reading can help.",
    },
    {
      id: "locked",
      title: "Case: The nightly import holds the lock",
      description:
        "A bulk import holds SQLite's write lock for 8 seconds. Clerk B's save waits its 5-second timeout and fails with sqlite3.OperationalError: database is locked.",
      systemState:
        "CLASSIFIED: 503 Service Unavailable with Retry-After, not 409; the version condition was never evaluated.",
      metrics: { lock_held_s: 8, wait_timeout_s: 5, status: 503 },
      explanation:
        "Optimistic concurrency still waits for locks. A lock timeout is an operational failure; reporting it as a conflict would send the clerk to re-read a record nobody changed.",
    },
    {
      id: "resolve",
      title: "Resolution: Re-read and decide",
      description:
        "Clerk B re-reads observation 42: -12 at version 4. B checks both receiver logs, agrees with A, and saves -12.5 with expected_version = 4.",
      systemState: "RESOLVED: stored -12.5 at version 5; both clerks' evidence was considered.",
      metrics: { versions: 5, corrections_lost: 0, retries: 1 },
      explanation:
        "A conflict is a decision for someone to make, here a person. Automated writers re-read and recompute instead, with a bound on attempts.",
    },
  ],
});
