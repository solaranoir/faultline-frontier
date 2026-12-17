import type { ConceptId } from "../concepts";

/**
 * One-sentence definitions for the 24 concepts (P5-03-08), shown in the
 * atlas inspector and the Engineering Network. Editorial drafts for the
 * owner's review. They define the idea; they don't claim a learner has it.
 */
export const conceptDefinitions: Readonly<Record<ConceptId, string>> = {
  "C-BR-01":
    "How a circuit breaker moves between closed, open and half-open so that callers fail fast while a dependency is unhealthy, instead of piling more load on it.",
  "C-BR-02":
    "Choosing what a service still does when a dependency fails: serve a labelled, bounded fallback where stale data is safe, and fail closed where it would be wrong.",
  "C-BR-03":
    "Proving a dependency has really recovered before sending it full traffic, with limited probes, gradual ramp-up and checks that recovery itself doesn't cause a new overload.",
  "C-PF-01":
    "Making a repeated request have the same effect as the first, using idempotency keys, stored outcomes and database constraints, so retries never double a side effect.",
  "C-PF-02":
    "Keeping related changes all-or-nothing across rows, services and messages, using transactions, outboxes, compensating actions and invariants that hold even when a step fails.",
  "C-PF-03":
    "Knowing which reads a system promises to be current, ordered or monotonic, and designing writes, versions and replicas so that promise holds under concurrency and lag.",
  "C-DC-01":
    "Running related tasks as one unit whose lifetime is bounded by a scope, so that they start together, fail together and are all cleaned up before the scope exits.",
  "C-DC-02":
    "Stopping work that is no longer needed, propagating the request promptly and safely, and knowing what cancellation can't undo, such as a call already running in a thread.",
  "C-DC-03":
    "Finding the interleavings where concurrent operations on shared state produce wrong results, such as check-then-act races and lost updates, and closing them with atomic operations or locks.",
  "C-SB-01":
    "Deciding when, how often and how far apart to retry, with backoff, jitter and shared budgets, so that recovering from transient failures doesn't multiply load on a struggling dependency.",
  "C-SB-02":
    "Bounding how long work may take with deadlines that propagate end to end, and treating a timeout as an unknown outcome rather than a failure.",
  "C-SB-03":
    "Knowing whether a message may be lost, duplicated or reordered, and building consumers and offsets so that every message still has exactly one controlled effect.",
  "C-LO-01":
    "Reading percentiles, rates, lag and error budgets correctly, including what an average hides and how the way a metric is measured shapes what it shows.",
  "C-LO-02":
    "Following one request across tasks, queues and services by carrying a trace context with it, so that logs and spans from different places can be joined.",
  "C-LO-03":
    "Working from symptoms to a cause with evidence: forming hypotheses, ruling them out with the signals available and separating what is observed from what is assumed.",
  "C-FG-01":
    "Writing correct asyncio code with coroutines, tasks and context, and knowing where execution can switch between them.",
  "C-FG-02":
    "How the event loop, threads and blocking calls interact at run time, so that slow synchronous work doesn't stall every other task.",
  "C-FG-03":
    "Writing tests that pin down behaviour deterministically, with fixtures, fakes, controlled clocks and checks such as mutation testing that show the tests would catch a regression.",
  "C-XT-01":
    "Listing the ways a system can fail, including partial failure, lost responses, skewed clocks and crashes between steps, before deciding how to handle each one.",
  "C-XT-02":
    "Stating the properties that must always hold, such as no oversold stock or one charge per order, and enforcing them where concurrent writers can't bypass them.",
  "C-XT-03":
    "Running experiments that give the same result every time, with seeded randomness, simulated time and recorded inputs, so that a comparison measures the change and not the noise.",
  "C-XT-04":
    "Comparing mitigations under the same faults and measuring what each one actually changes, including the new load or failure modes it introduces.",
  "C-XT-05":
    "Tracing a failure that spans several services back to its cause when each part looks healthy on its own and the evidence is split across them.",
  "C-XT-06":
    "Designing tests that reproduce the failures that matter, using fault injection, reference models, property-based tests and contract tests, rather than only the happy path.",
};
