import type { Relationship } from "./schemas";

/**
 * Relationships authored for the atlas (P5-03-09). Unlike the derived edges
 * (lesson prerequisites and the concept map), these state a meaning, so each
 * one waits on the owner's editorial review. Evidence names the lessons that
 * teach the link; for concept pairs, those whose quiz questions or tests are
 * mapped to both concepts in concept-map.ts.
 *
 * Endpoints are node ids. `related` and `contrasts` pairs may be written in
 * either order; the graph stores them in canonical order.
 */
export type EditorialEdge = {
  from: string;
  to: string;
  relationship: Relationship;
  explanation: string;
  evidence: readonly string[];
};

export const editorialEdges: readonly EditorialEdge[] = [
  // related
  {
    from: "concept:C-DC-03",
    to: "concept:C-PF-01",
    relationship: "related",
    explanation:
      "A check-then-insert race is how a duplicate slips past an idempotency check: the key only protects the write if checking and writing are one atomic step.",
    evidence: ["duplicate-writes", "last-item"],
  },
  {
    from: "concept:C-PF-02",
    to: "concept:C-SB-03",
    relationship: "related",
    explanation:
      "A message should announce only a change that has committed. The transactional outbox and checkpoints that commit with their effects tie delivery to the transaction.",
    evidence: ["transactional-outbox", "vanishing-checkpoint"],
  },
  {
    from: "concept:C-FG-01",
    to: "concept:C-LO-02",
    relationship: "related",
    explanation: "ContextVars carry a trace id through concurrent tasks without passing it through every function.",
    evidence: ["context-vars", "distributed-tracing"],
  },
  {
    from: "concept:C-PF-01",
    to: "concept:C-SB-02",
    relationship: "related",
    explanation:
      "A timeout doesn't say whether the write happened, so whatever follows it has to be safe to repeat.",
    evidence: ["duplicate-writes", "phantom-commit"],
  },
  {
    from: "concept:C-SB-01",
    to: "concept:C-SB-02",
    relationship: "related",
    explanation: "A retry is only worth sending while the request's deadline still allows it, so the deadline bounds the retries.",
    evidence: ["request-deadlines"],
  },
  {
    from: "concept:C-SB-01",
    to: "concept:C-PF-01",
    relationship: "related",
    explanation: "A lost response makes the client retry, so a retried write must be idempotent or it doubles the effect.",
    evidence: ["retries-and-shutdown", "tail-latency-and-isolation"],
  },
  {
    from: "concept:C-DC-01",
    to: "concept:C-DC-02",
    relationship: "related",
    explanation: "When one task in a group fails, the group cancels the others and waits for them to finish before it exits.",
    evidence: ["taskgroup"],
  },
  {
    from: "concept:C-DC-02",
    to: "concept:C-FG-02",
    relationship: "related",
    explanation: "Cancelling an awaited to_thread call doesn't stop the thread: the work keeps running and keeps its slot.",
    evidence: ["to-thread"],
  },
  {
    from: "concept:C-LO-01",
    to: "concept:C-XT-03",
    relationship: "related",
    explanation:
      "A load test that stops sending while the system is slow hides the latency it should measure (coordinated omission). Honest numbers need a fixed, reproducible schedule.",
    evidence: ["adaptive-limits"],
  },
  {
    from: "concept:C-FG-03",
    to: "concept:C-XT-03",
    relationship: "related",
    explanation: "A fake clock makes tests of timing behaviour, such as breaker cool-downs, give the same result every run.",
    evidence: ["backpressure-and-failures"],
  },

  // contrasts
  {
    from: "concept:C-BR-02",
    to: "concept:C-PF-03",
    relationship: "contrasts",
    explanation:
      "A stale fallback gives up the freshness a consistency guarantee promises. Where that promise matters, fail closed instead of degrading.",
    evidence: ["graceful-degradation"],
  },
  {
    from: "concept:C-DC-02",
    to: "concept:C-PF-02",
    relationship: "contrasts",
    explanation: "Cancelling a task stops its work but doesn't undo what it has already written. Rolling back is a separate step.",
    evidence: ["cancellation-and-rollback"],
  },

  // extends: foundation to expanded
  {
    from: "concept:C-BR-01",
    to: "concept:C-BR-03",
    relationship: "extends",
    explanation:
      "The half-open state is the breaker's own recovery check. Recovery verification widens it into limited probes and a controlled ramp under concurrency.",
    evidence: ["circuit-breaker-recovery", "recovery-stampede"],
  },
  {
    from: "concept:C-DC-03",
    to: "concept:C-XT-02",
    relationship: "extends",
    explanation:
      "Closing one race protects one operation. An invariant, such as never overselling, states the rule every concurrent writer has to keep.",
    evidence: ["last-item", "expiring-claim"],
  },
  {
    from: "concept:C-LO-01",
    to: "concept:C-LO-03",
    relationship: "extends",
    explanation: "Reading percentiles and burn rates correctly comes first; diagnosis uses them as evidence for and against a cause.",
    evidence: ["green-dashboard"],
  },
  {
    from: "concept:C-FG-03",
    to: "concept:C-XT-06",
    relationship: "extends",
    explanation: "Passing tests are the start. Mutation testing checks that the tests would catch the faults that matter.",
    evidence: ["mutant-in-the-machine", "testing-assumptions"],
  },
  {
    from: "concept:C-PF-01",
    to: "concept:C-SB-03",
    relationship: "extends",
    explanation:
      "An idempotent write grows into a replay-safe consumer that records each message id in the same transaction as its effect.",
    evidence: ["replay-safe-consumers"],
  },

  // mitigates: technique to the failure a mission is about
  {
    from: "concept:C-BR-01",
    to: "mission:recovery-stampede",
    relationship: "mitigates",
    explanation:
      "A half-open breaker admits a limited number of probes, so recovery traffic doesn't overwhelm a dependency that has just come back.",
    evidence: ["recovery-stampede"],
  },
  {
    from: "concept:C-SB-01",
    to: "mission:cache-creek",
    relationship: "mitigates",
    explanation: "Jitter spreads out the retries of clients that failed together, so they don't all return at the same moment.",
    evidence: ["cache-creek"],
  },
  {
    from: "concept:C-SB-01",
    to: "mission:noisy-neighbor",
    relationship: "mitigates",
    explanation: "Backoff with jitter and a shared retry budget keep retries from multiplying across layers.",
    evidence: ["noisy-neighbor"],
  },
];
