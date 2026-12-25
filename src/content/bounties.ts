import { getLab } from "./labs";
import { getLearningModule, getLessonPath } from "./catalog";
import {
  BountySchema,
  REWARD_POINTS,
  type Bounty,
  type BountyInput,
  type BountyKind,
  type BountyRank,
} from "../schemas/bounty";

/**
 * The Bounty Board catalog (ADR 0003, #134).
 *
 * Bump BOUNTY_CATALOG_VERSION whenever anything the scheduler reads changes:
 * adding or retiring a bounty, or changing a kind, ref, rank or requires.
 * Days already assigned keep their bounty; only future picks change.
 * `bounties.test.ts` enforces the bump with a fingerprint per version.
 *
 * Rank policy (authored, recorded in the 4.2 PR):
 * - quizzes on intermediate lessons: greenhorn; on advanced lessons: deputy;
 * - intermediate challenges: deputy; advanced challenges and labs: marshal;
 * - beginner warm-up challenges (#136): greenhorn.
 *
 * `requires` is the lesson's own prerequisite lessons (its free-text
 * prerequisites that name another lesson). Challenges and labs also require
 * their own lesson, except the warm-ups: they are self-contained, so like
 * the Greenhorn quizzes they require nothing. Requirements only decide what
 * can be assigned; they never lock content.
 *
 * Version history: 1, the 4.2 catalog; 2, adds the three warm-ups (#136);
 * 3, adds the to_thread and ContextVars challenges (#188); 4, adds the
 * 7.4 pilot labs (ticket 90); 5, adds the Silent Outpost lab (ticket 90);
 * 6, adds the six lessons decomposed from When Everything Works Until It
 * Doesn't, retires its backoff warm-up and gives it the recovery coordinator
 * challenge (issue 287); 7, adds the four lessons decomposed from Out of
 * Time, retires its timeout warm-up and gives Last Dispatch its client
 * challenge (issue 325); 8, adds the four lessons decomposed from
 * Accepting Work Isn't Finishing It and gives its Signal Processing Pipeline
 * lab a challenge (issue 322); 9, adds the five lessons decomposed from
 * Correct at the Boundary, gives its Observation Correction Service lab a
 * challenge, and moves later lessons' requirements to the new lessons that
 * now hold what they build on (issue 338); 10, adds the six lessons
 * decomposed from Atomicity Has Boundaries, gives its radio observation relay
 * lab a challenge, and moves later lessons' requirements the same way
 * (issue 329); 11, adds the two lessons split from The Green Dashboard
 * Incident and moves its requirements to them (issue 326); 12, adds The
 * Missing Dispatch and Yesterday's Orders (issue 330); 13, adds the four
 * lessons split from Sagas and Clock Skew and gives sagas a challenge (issue
 * 337); 14, adds the five lessons split from Copies Have Obligations, gives
 * it the first replicated-store challenge, and moves its requirement from
 * the retired Out of Time title to Word Travels Slow (issue 334); 15, adds the
 * five lessons split from Redundancy Is Not Resilience, gives it the required
 * recovery challenge, and moves Test the Assumptions' requirement to the
 * hashing and repair lessons (issue 324).
 */
export const BOUNTY_CATALOG_VERSION = 16;

const quiz = (
  ref: string,
  rank: BountyRank,
  reward: string,
  requires: string[],
): BountyInput => ({
  id: `bounty.quiz.${ref}`,
  kind: "quiz",
  ref,
  rank,
  requires,
  reward: { title: reward },
});

const challenge = (
  ref: string,
  rank: BountyRank,
  reward: string,
  requires: string[],
): BountyInput => ({
  id: `bounty.challenge.${ref}`,
  kind: "challenge",
  ref,
  rank,
  requires: [...requires, ref],
  reward: { title: reward },
});

/** A beginner warm-up challenge: self-contained, so it requires no lesson. */
const warmup = (ref: string, reward: string): BountyInput => ({
  id: `bounty.challenge.${ref}`,
  kind: "challenge",
  ref,
  rank: "greenhorn",
  requires: [],
  reward: { title: reward },
});

const lab = (
  ref: string,
  rank: BountyRank,
  reward: string,
  requires: string[],
): BountyInput => ({
  id: `bounty.lab.${ref}`,
  kind: "lab",
  ref,
  rank,
  requires: [...requires, ref],
  reward: { title: reward },
});

/** Raw entries in learning-path order; validated by `bounties.test.ts`. */
export const bountyInputs: readonly BountyInput[] = [
  // Circuit Breaker Recovery
  quiz("circuit-breaker-recovery", "greenhorn", "Breaker Reader", []),
  challenge("circuit-breaker-recovery", "deputy", "Breaker Smith", []),
  // Fail Closed or Degrade Gracefully?
  quiz("graceful-degradation", "greenhorn", "Fallback Wrangler", []),
  // Duplicate Writes
  quiz("duplicate-writes", "greenhorn", "Phantom Spotter", []),
  warmup("duplicate-writes", "Key Keeper"),
  lab("duplicate-writes", "marshal", "Phantom Buster", []),
  // TaskGroup
  quiz("taskgroup", "greenhorn", "Posse Organizer", []),
  lab("taskgroup", "marshal", "Posse Keeper", []),
  // to_thread
  quiz("to-thread", "greenhorn", "Trail Clearer", []),
  challenge("to-thread", "deputy", "Trail Keeper", []),
  // ContextVars
  quiz("context-vars", "greenhorn", "Outlaw Tracer", []),
  challenge("context-vars", "deputy", "Trail Tracer", []),
  // The Missing Supply Crate
  quiz("missing-supply-crate", "greenhorn", "Crate Counter", []),
  challenge("missing-supply-crate", "deputy", "Quartermaster", []),
  // The Silent Relay
  quiz("silent-relay", "greenhorn", "Relay Listener", []),
  challenge("silent-relay", "deputy", "Patient Rider", []),
  // The Shipment That Arrived Twice
  quiz("shipment-arrived-twice", "greenhorn", "Depot Clerk", [
    "missing-supply-crate",
  ]),
  challenge("shipment-arrived-twice", "deputy", "Duplicate Catcher", [
    "missing-supply-crate",
  ]),
  // The Fractured Watch
  quiz("fractured-watch", "greenhorn", "Night Watch", ["taskgroup"]),
  challenge("fractured-watch", "deputy", "Watch Captain", ["taskgroup"]),
  // A Badge Without a Bloodline
  quiz("badge-without-bloodline", "greenhorn", "Badge Reader", []),
  challenge("badge-without-bloodline", "deputy", "Badge Smith", []),
  // Yesterday's Weather Report
  quiz("yesterdays-weather", "greenhorn", "Forecast Reader", []),
  challenge("yesterdays-weather", "deputy", "Almanac Keeper", []),
  // When Everything Works Until It Doesn't (the capstone of issue 287). Its six
  // prerequisite lessons exceed the four-lesson limit, so the bounties require
  // the ones the recovery coordinator is built from.
  quiz(
    "distributed-systems-failure-recovery-01",
    "greenhorn",
    "First Responder",
    [
      "silent-relay",
      "fractured-watch",
      "badge-without-bloodline",
      "yesterdays-weather",
    ],
  ),
  challenge(
    "distributed-systems-failure-recovery-01",
    "deputy",
    "Recovery Marshal",
    ["silent-relay", "fractured-watch", "badge-without-bloodline"],
  ),
  // Out of Time: Racing the Deadline
  quiz("request-deadlines", "greenhorn", "Clock Watcher", []),
  challenge("request-deadlines", "deputy", "Deadline Rider", []),
  // Hold Your Horses: Concurrency Limits
  quiz("concurrency-limits", "greenhorn", "Gate Keeper", ["request-deadlines"]),
  challenge("concurrency-limits", "deputy", "Permit Clerk", [
    "request-deadlines",
  ]),
  // Word Travels Slow: Read-After-Write Consistency
  quiz("read-after-write-consistency", "greenhorn", "Ledger Reader", []),
  challenge("read-after-write-consistency", "deputy", "Replica Wrangler", []),
  // Controlled Demolition: Fault Injection
  quiz("fault-injection", "greenhorn", "Demolition Scout", [
    "request-deadlines",
  ]),
  challenge("fault-injection", "deputy", "Blast Master", ["request-deadlines"]),
  // Last Dispatch (issue 325's cumulative lab, the old Out of Time slug)
  quiz("deadlines-and-concurrency", "greenhorn", "Deadline Keeper", [
    "request-deadlines",
    "concurrency-limits",
    "context-vars",
  ]),
  challenge("deadlines-and-concurrency", "deputy", "Last Dispatcher", [
    "request-deadlines",
    "concurrency-limits",
    "context-vars",
  ]),
  // The Bottleneck Trail: Backpressure and Bounded Queues
  quiz("backpressure-and-queues", "greenhorn", "Spot Counter", [
    "concurrency-limits",
  ]),
  challenge("backpressure-and-queues", "deputy", "Bottleneck Breaker", [
    "concurrency-limits",
  ]),
  // No Taking It Back: Cancellation, Commit, and Rollback
  quiz("cancellation-and-rollback", "greenhorn", "Teller's Witness", [
    "duplicate-writes",
    "request-deadlines",
  ]),
  challenge("cancellation-and-rollback", "deputy", "Commit Guard", [
    "duplicate-writes",
    "request-deadlines",
  ]),
  // When the Posse Falls Apart: ExceptionGroup and except*
  quiz("exception-groups", "greenhorn", "Posse Counter", ["taskgroup"]),
  challenge("exception-groups", "deputy", "Fault Sorter", ["taskgroup"]),
  // Signals on the Wind: Async Iterators and Streaming
  quiz("async-iterators", "greenhorn", "Signal Listener", [
    "backpressure-and-queues",
  ]),
  challenge("async-iterators", "deputy", "Stream Tracker", [
    "backpressure-and-queues",
  ]),
  // The Signal Processing Pipeline (issue 322's cumulative lab, the old
  // Accepting Work Isn't Finishing It slug). Its challenge requires three of
  // the four prerequisite lessons, because a bounty requires at most four.
  quiz("backpressure-and-failures", "greenhorn", "Floodgate Keeper", [
    "backpressure-and-queues",
    "cancellation-and-rollback",
    "exception-groups",
    "async-iterators",
  ]),
  challenge("backpressure-and-failures", "deputy", "Pipeline Boss", [
    "backpressure-and-queues",
    "exception-groups",
    "async-iterators",
  ]),
  // Two Clerks, One Ledger: Optimistic Concurrency Control
  quiz("optimistic-concurrency", "greenhorn", "Version Keeper", [
    "stale-marshal",
    "duplicate-writes",
    "cancellation-and-rollback",
  ]),
  challenge("optimistic-concurrency", "deputy", "Conflict Catcher", [
    "stale-marshal",
    "duplicate-writes",
    "cancellation-and-rollback",
  ]),
  // Following the Signal: Distributed Tracing
  quiz("distributed-tracing", "greenhorn", "Span Reader", ["context-vars"]),
  challenge("distributed-tracing", "deputy", "Span Stitcher", ["context-vars"]),
  // Terms of the Treaty: Service Contracts and Compatibility
  quiz("service-contracts", "greenhorn", "Treaty Reader", [
    "badge-without-bloodline",
  ]),
  challenge("service-contracts", "deputy", "Treaty Keeper", [
    "badge-without-bloodline",
  ]),
  // Carved in Stone: Dataclasses and Value Objects
  quiz("dataclasses-and-value-objects", "greenhorn", "Stone Carver", [
    "service-contracts",
  ]),
  challenge("dataclasses-and-value-objects", "deputy", "Value Smith", [
    "service-contracts",
  ]),
  // Tools of the Trade: Configured Callables and Exception Translation
  quiz("configured-callables-and-errors", "greenhorn", "Tool Fitter", [
    "exception-groups",
  ]),
  challenge("configured-callables-and-errors", "deputy", "Error Translator", [
    "exception-groups",
  ]),
  // The Observation Correction Service (issue 338's cumulative lab, the old
  // Correct at the Boundary slug). A bounty requires at most four lessons, so
  // both leave out Terms of the Treaty, which Carved in Stone already
  // requires; the challenge, which also requires its own lesson, leaves out
  // Following the Signal too, since its graded code uses request IDs, not
  // traces. The challenge is advanced, so it is a marshal bounty.
  quiz("service-boundaries", "greenhorn", "Boundary Rider", [
    "optimistic-concurrency",
    "distributed-tracing",
    "dataclasses-and-value-objects",
    "configured-callables-and-errors",
  ]),
  challenge("service-boundaries", "marshal", "Correction Marshal", [
    "optimistic-concurrency",
    "dataclasses-and-value-objects",
    "configured-callables-and-errors",
  ]),
  // Atomicity Has Boundaries: Database Isolation and Business Invariants
  quiz("isolation-and-invariants", "greenhorn", "Strongbox Clerk", [
    "optimistic-concurrency",
    "cancellation-and-rollback",
  ]),
  challenge("isolation-and-invariants", "deputy", "Invariant Keeper", [
    "optimistic-concurrency",
    "cancellation-and-rollback",
  ]),
  // The Dispatch That Never Left: Transactional Outboxes
  quiz("transactional-outbox", "greenhorn", "Outbox Clerk", [
    "isolation-and-invariants",
    "service-boundaries",
  ]),
  challenge("transactional-outbox", "deputy", "Dispatch Keeper", [
    "isolation-and-invariants",
    "service-boundaries",
  ]),
  // The Echo That Arrived Twice: Replay-Safe Consumers
  quiz("replay-safe-consumers", "greenhorn", "Echo Listener", [
    "transactional-outbox",
    "shipment-arrived-twice",
  ]),
  challenge("replay-safe-consumers", "deputy", "Echo Tamer", [
    "transactional-outbox",
    "shipment-arrived-twice",
  ]),
  // Different Signals, Different Routes: singledispatch
  quiz("single-dispatch", "greenhorn", "Route Sorter", [
    "replay-safe-consumers",
  ]),
  challenge("single-dispatch", "deputy", "Chute Builder", [
    "replay-safe-consumers",
  ]),
  // The Gatekeeper: Python Descriptors
  quiz("descriptors", "greenhorn", "Gate Watcher", [
    "single-dispatch",
    "dataclasses-and-value-objects",
  ]),
  challenge("descriptors", "deputy", "Gatekeeper", [
    "single-dispatch",
    "dataclasses-and-value-objects",
  ]),
  // Leave No Trace: pytest Fixtures
  quiz("pytest-fixtures", "greenhorn", "Camp Sweeper", ["descriptors"]),
  challenge("pytest-fixtures", "deputy", "Trailless Ranger", ["descriptors"]),
  // Both Sides of the Boundary: the radio observation relay (issue 329's
  // cumulative lab, the old Atomicity Has Boundaries slug). A bounty requires
  // at most four lessons, so both leave out singledispatch and descriptors,
  // which the graded code doesn't use; the challenge, which also requires its
  // own lesson, leaves out Leave No Trace too, since its graded code is the
  // relay, not fixtures. The challenge is intermediate, so it is a deputy
  // bounty.
  quiz("outbox-and-replay-safety", "greenhorn", "Relay Rider", [
    "isolation-and-invariants",
    "transactional-outbox",
    "replay-safe-consumers",
    "pytest-fixtures",
  ]),
  challenge("outbox-and-replay-safety", "deputy", "Relay Deputy", [
    "isolation-and-invariants",
    "transactional-outbox",
    "replay-safe-consumers",
  ]),
  // The Burning Ledger: Error Budgets and Multi-Window Alerting
  quiz("error-budgets", "greenhorn", "Ledger Keeper", ["graceful-degradation"]),
  challenge("error-budgets", "deputy", "Burn Watcher", ["graceful-degradation"]),
  // Follow the Freight: Trace Context Across Queues
  quiz("queue-tracing", "greenhorn", "Freight Tracker", [
    "distributed-tracing",
    "context-vars",
  ]),
  challenge("queue-tracing", "deputy", "Crate Tagger", [
    "distributed-tracing",
    "context-vars",
  ]),
  // The Green Dashboard Incident: Measuring What Users Experience. Issue 326
  // moved its prerequisites from Measured Reactions and Following the Signal
  // to the two lessons above, which now hold what it builds on.
  quiz("green-dashboard", "greenhorn", "Signal Reader", [
    "error-budgets",
    "queue-tracing",
  ]),
  challenge("green-dashboard", "deputy", "Incident Unmasker", [
    "error-budgets",
    "queue-tracing",
  ]),
  lab("green-dashboard", "marshal", "Tail Tracker", [
    "error-budgets",
    "queue-tracing",
  ]),
  // The Missing Dispatch: Reorder Buffers and Sequence Gaps. Issue 330
  quiz("missing-dispatch", "greenhorn", "Slip Counter", ["replay-safe-consumers"]),
  challenge("missing-dispatch", "deputy", "Gap Keeper", ["replay-safe-consumers"]),
  // Yesterday's Orders: Version-Aware Caching. Issue 330
  quiz("yesterdays-orders", "greenhorn", "Order Clerk", ["dataclasses-and-value-objects"]),
  challenge("yesterdays-orders", "deputy", "Seal Keeper", ["dataclasses-and-value-objects"]),
  // When Clocks Disagree. Issue 337
  quiz("clocks-disagree", "greenhorn", "Clock Reader", ["out-of-order", "missing-dispatch"]),
  challenge("clocks-disagree", "deputy", "Timekeeper", ["out-of-order", "missing-dispatch"]),
  // Find the Counterexample. Issue 337
  quiz("find-the-counterexample", "greenhorn", "Bucket Prober", ["pytest-fixtures"]),
  challenge("find-the-counterexample", "deputy", "Counterexample Scout", ["pytest-fixtures"]),
  // Preserve the Contract. Issue 337
  quiz("preserve-the-contract", "greenhorn", "Signature Clerk", ["configured-callables-and-errors"]),
  challenge("preserve-the-contract", "deputy", "Contract Keeper", ["configured-callables-and-errors"]),
  // The Dispatch Manifest. Issue 337
  quiz("dispatch-manifest", "greenhorn", "Manifest Checker", ["service-contracts"]),
  challenge("dispatch-manifest", "deputy", "Manifest Warden", ["service-contracts"]),
  // Recovery Is the Normal Path
  quiz("sagas-and-clock-skew", "greenhorn", "Saga Teller", [
    "distributed-systems-failure-recovery-01",
    "transactional-outbox",
  ]),
  challenge("sagas-and-clock-skew", "marshal", "Saga Marshal", [
    "distributed-systems-failure-recovery-01",
    "transactional-outbox",
  ]),
  // Copies Have Obligations. Issue 334
  quiz("replication-and-quorums", "deputy", "Quorum Counter", [
    "read-after-write-consistency",
    "optimistic-concurrency",
  ]),
  challenge("replication-and-quorums", "deputy", "Quorum Keeper", [
    "read-after-write-consistency",
    "optimistic-concurrency",
  ]),
  // The Late Dispatch. Issue 334
  quiz("late-dispatch", "greenhorn", "Lag Reader", [
    "replication-and-quorums",
    "read-after-write-consistency",
    "missing-dispatch",
  ]),
  challenge("late-dispatch", "marshal", "Barrier Marshal", [
    "replication-and-quorums",
    "read-after-write-consistency",
    "missing-dispatch",
  ]),
  // One Truth, Many Copies. Issue 334
  quiz("one-truth-many-copies", "greenhorn", "History Reader", [
    "replication-and-quorums",
    "late-dispatch",
    "clocks-disagree",
  ]),
  challenge("one-truth-many-copies", "marshal", "Register Auditor", [
    "replication-and-quorums",
    "late-dispatch",
    "clocks-disagree",
  ]),
  // Wait for the Signal. Issue 334
  quiz("wait-for-the-signal", "greenhorn", "Signal Watcher", [
    "concurrency-limits",
    "cancellation-and-rollback",
    "replication-and-quorums",
  ]),
  challenge("wait-for-the-signal", "deputy", "Signal Keeper", [
    "concurrency-limits",
    "cancellation-and-rollback",
    "replication-and-quorums",
  ]),
  // Ghosts in the Registry. Issue 334
  quiz("ghosts-in-the-registry", "greenhorn", "Ghost Spotter", ["pytest-fixtures", "wait-for-the-signal"]),
  challenge("ghosts-in-the-registry", "deputy", "Registry Warden", ["pytest-fixtures", "wait-for-the-signal"]),
  // One Contract, Many Implementations. Issue 334
  quiz("one-contract", "greenhorn", "Contract Reader", ["pytest-fixtures", "service-contracts"]),
  challenge("one-contract", "deputy", "Fake Finder", ["pytest-fixtures", "service-contracts"]),
  // The Fifth Outpost. Issue 324
  quiz("fifth-outpost", "greenhorn", "Ring Reader", ["replication-and-quorums", "find-the-counterexample"]),
  challenge("fifth-outpost", "deputy", "Key Placer", ["replication-and-quorums", "find-the-counterexample"]),
  // The Missing Dispatches. Issue 324
  quiz("missing-dispatches", "greenhorn", "Digest Reader", [
    "replication-and-quorums",
    "late-dispatch",
    "fifth-outpost",
  ]),
  challenge("missing-dispatches", "marshal", "Dispatch Mender", [
    "replication-and-quorums",
    "late-dispatch",
    "fifth-outpost",
  ]),
  // An Incomplete Signal. Issue 324
  quiz("incomplete-signal", "greenhorn", "Gap Spotter", [
    "graceful-degradation",
    "deadlines-and-concurrency",
    "service-contracts",
  ]),
  challenge("incomplete-signal", "deputy", "Signal Auditor", [
    "graceful-degradation",
    "deadlines-and-concurrency",
    "service-contracts",
  ]),
  // Close Every Gate. Issue 324
  quiz("close-every-gate", "greenhorn", "Stack Watcher", ["taskgroup", "pytest-fixtures", "cancellation-and-rollback"]),
  challenge("close-every-gate", "deputy", "Gate Closer", ["taskgroup", "pytest-fixtures", "cancellation-and-rollback"]),
  // Yesterday's Coordinates. Issue 324
  quiz("yesterdays-coordinates", "greenhorn", "Cache Reader", [
    "dataclasses-and-value-objects",
    "descriptors",
    "yesterdays-orders",
  ]),
  challenge("yesterdays-coordinates", "deputy", "Coordinate Keeper", [
    "dataclasses-and-value-objects",
    "descriptors",
    "yesterdays-orders",
  ]),
  // Redundancy Is Not Resilience. Issue 324 keeps the quiz reward's name
  quiz("data-distribution-and-repair", "deputy", "Ring Mender", [
    "missing-dispatches",
    "replication-and-quorums",
    "fifth-outpost",
  ]),
  challenge("data-distribution-and-repair", "marshal", "Convergence Marshal", [
    "missing-dispatches",
    "replication-and-quorums",
    "fifth-outpost",
  ]),
  // The Crowded Claim (issue 343)
  quiz("crowded-claim", "greenhorn", "Claim Counter", ["fifth-outpost", "find-the-counterexample"]),
  challenge("crowded-claim", "deputy", "Claim Splitter", ["fifth-outpost", "find-the-counterexample"]),
  // Rebuilding the Bridge (issue 343)
  quiz("rebuilding-the-bridge", "greenhorn", "Bridge Inspector", [
    "service-contracts",
    "optimistic-concurrency",
    "pytest-fixtures",
  ]),
  challenge("rebuilding-the-bridge", "deputy", "Bridge Builder", [
    "service-contracts",
    "optimistic-concurrency",
    "pytest-fixtures",
  ]),
  // Terms of Entry (issue 343)
  quiz("terms-of-entry", "greenhorn", "Gate Clerk", ["service-contracts", "descriptors", "dispatch-manifest"]),
  challenge("terms-of-entry", "deputy", "Papers Examiner", [
    "service-contracts",
    "descriptors",
    "dispatch-manifest",
  ]),
  // The Mutant in the Machine (issue 343)
  quiz("mutant-in-the-machine", "greenhorn", "Mutant Spotter", ["find-the-counterexample", "one-contract"]),
  challenge("mutant-in-the-machine", "deputy", "Mutant Hunter", ["find-the-counterexample", "one-contract"]),
  // Test the Assumptions: the token-bucket lab since issue 343
  quiz("testing-assumptions", "deputy", "Assumption Tester", [
    "mutant-in-the-machine",
    "find-the-counterexample",
    "clocks-disagree",
  ]),
  challenge("testing-assumptions", "marshal", "Bucket Prover", [
    "mutant-in-the-machine",
    "find-the-counterexample",
    "clocks-disagree",
  ]),
  // A Controlled Outcome for Every Message
  quiz("poison-messages-and-shedding", "greenhorn", "Poison Taster", [
    "backpressure-and-failures",
    "replay-safe-consumers",
    "duplicate-writes",
  ]),
  lab("poison-messages-and-shedding", "marshal", "Quarantine Officer", [
    "backpressure-and-failures",
    "replay-safe-consumers",
    "duplicate-writes",
  ]),
  // The Success Nobody Heard About
  quiz("retries-and-shutdown", "greenhorn", "Storm Watcher", [
    "duplicate-writes",
    "distributed-systems-failure-recovery-01",
    "poison-messages-and-shedding",
  ]),
  lab("retries-and-shutdown", "marshal", "Stampede Spreader", [
    "duplicate-writes",
    "distributed-systems-failure-recovery-01",
    "poison-messages-and-shedding",
  ]),
  // Slow Is Not Down
  quiz("tail-latency-and-isolation", "deputy", "Bulkhead Builder", [
    "retries-and-shutdown",
    "circuit-breaker-recovery",
    "stale-marshal",
  ]),
  // Don't Multiply the Damage
  quiz("controlling-downstream-work", "deputy", "Damage Limiter", [
    "tail-latency-and-isolation",
    "deadlines-and-concurrency",
    "context-vars",
  ]),
  // The Half-Open Stampede
  quiz("recovery-stampede", "deputy", "Stampede Scout", [
    "circuit-breaker-recovery",
    "to-thread",
    "controlling-downstream-work",
  ]),
  challenge("recovery-stampede", "marshal", "Stampede Tamer", [
    "circuit-breaker-recovery",
    "to-thread",
    "controlling-downstream-work",
  ]),
  lab("recovery-stampede", "marshal", "Probe Marshal", [
    "circuit-breaker-recovery",
    "to-thread",
    "controlling-downstream-work",
  ]),
  // The Last Item Problem
  quiz("last-item", "deputy", "Stockkeeper", [
    "optimistic-concurrency",
    "sagas-and-clock-skew",
    "duplicate-writes",
  ]),
  challenge("last-item", "marshal", "Last Kit Guardian", [
    "optimistic-concurrency",
    "sagas-and-clock-skew",
    "duplicate-writes",
  ]),
  lab("last-item", "marshal", "Antenna Kit Auditor", [
    "optimistic-concurrency",
    "sagas-and-clock-skew",
    "duplicate-writes",
  ]),
  // The Expiring Claim
  quiz("expiring-claim", "deputy", "Claim Assessor", [
    "stale-marshal",
    "last-item",
    "taskgroup",
  ]),
  challenge("expiring-claim", "marshal", "Lease Breaker", [
    "stale-marshal",
    "last-item",
    "taskgroup",
  ]),
  lab("expiring-claim", "marshal", "Fencing Master", [
    "stale-marshal",
    "last-item",
    "taskgroup",
  ]),
  // What Happened vs What Is Known
  quiz("what-happened-vs-known", "deputy", "Record Keeper", [
    "transactional-outbox",
    "replication-and-quorums",
    "expiring-claim",
  ]),
  // The Vanishing Checkpoint
  quiz("vanishing-checkpoint", "deputy", "Checkpoint Clerk", [
    "stale-marshal",
    "expiring-claim",
    "poison-messages-and-shedding",
  ]),
  challenge("vanishing-checkpoint", "marshal", "Offset Keeper", [
    "stale-marshal",
    "expiring-claim",
    "poison-messages-and-shedding",
  ]),
  lab("vanishing-checkpoint", "marshal", "Crash Survivor", [
    "stale-marshal",
    "expiring-claim",
    "poison-messages-and-shedding",
  ]),
  // The Stampede at Cache Creek
  quiz("cache-creek", "deputy", "Creek Watcher", [
    "controlling-downstream-work",
    "recovery-stampede",
    "deadlines-and-concurrency",
  ]),
  challenge("cache-creek", "marshal", "Herd Breaker", [
    "controlling-downstream-work",
    "recovery-stampede",
    "deadlines-and-concurrency",
  ]),
  lab("cache-creek", "marshal", "Cold Cache Survivor", [
    "controlling-downstream-work",
    "recovery-stampede",
    "deadlines-and-concurrency",
  ]),
  // The Overloaded Outpost
  quiz("overloaded-outpost", "deputy", "Outpost Lookout", [
    "backpressure-and-failures",
    "poison-messages-and-shedding",
    "cache-creek",
  ]),
  challenge("overloaded-outpost", "marshal", "Outpost Defender", [
    "backpressure-and-failures",
    "poison-messages-and-shedding",
    "cache-creek",
  ]),
  lab("overloaded-outpost", "marshal", "Load Breaker", [
    "backpressure-and-failures",
    "poison-messages-and-shedding",
    "cache-creek",
  ]),
  // The Noisy Neighbor
  quiz("noisy-neighbor", "deputy", "Fair Dealer", [
    "controlling-downstream-work",
    "tail-latency-and-isolation",
    "overloaded-outpost",
  ]),
  challenge("noisy-neighbor", "deputy", "Tenant Peacemaker", [
    "controlling-downstream-work",
    "tail-latency-and-isolation",
    "overloaded-outpost",
  ]),
  // Measured Reactions
  quiz("adaptive-limits", "deputy", "Steady Hand", [
    "controlling-downstream-work",
    "context-vars",
    "noisy-neighbor",
  ]),
  challenge("adaptive-limits", "deputy", "Limit Tuner", [
    "controlling-downstream-work",
    "context-vars",
    "noisy-neighbor",
  ]),
  // The Phantom Commit
  quiz("phantom-commit", "greenhorn", "Commit Witness", [
    "duplicate-writes",
    "transactional-outbox",
    "what-happened-vs-known",
  ]),
  challenge("phantom-commit", "deputy", "Phantom Hunter", [
    "duplicate-writes",
    "transactional-outbox",
    "what-happened-vs-known",
  ]),
  // The Out-of-Order Outpost
  quiz("out-of-order", "greenhorn", "Mail Sorter", [
    "replay-safe-consumers",
    "missing-dispatch",
  ]),
  challenge("out-of-order", "deputy", "Order Restorer", [
    "replay-safe-consumers",
    "missing-dispatch",
  ]),
  // The Snapshot Smuggler
  quiz("snapshot-smuggler", "greenhorn", "Snapshot Inspector", [
    "out-of-order",
    "optimistic-concurrency",
  ]),
  challenge("snapshot-smuggler", "deputy", "Smuggler Catcher", [
    "out-of-order",
    "optimistic-concurrency",
  ]),
  // The Two-Version Frontier
  quiz("two-version-frontier", "greenhorn", "Migration Guide", [
    "rebuilding-the-bridge",
    "service-contracts",
  ]),
  challenge("two-version-frontier", "deputy", "Rollback Ranger", [
    "rebuilding-the-bridge",
    "service-contracts",
  ]),
  // The Stale Marshal
  quiz("stale-marshal", "greenhorn", "Race Caller", []),
  challenge("stale-marshal", "deputy", "Race Settler", []),
];

/** Validated when the module loads, like the lessons: a bad entry fails the build and every test. */
export const bounties: readonly Bounty[] = bountyInputs.map((input) =>
  BountySchema.parse(input),
);

const bountiesById = new Map(bounties.map((bounty) => [bounty.id, bounty]));

export function getBounty(id: string): Bounty | undefined {
  return bountiesById.get(id);
}

/** What the board shows for a bounty, derived from the content it points at. */
export type BountyView = {
  id: string;
  kind: BountyKind;
  rank: BountyRank;
  title: string;
  brief: string;
  lessonTitle: string;
  path: string;
  reward: { title: string; points: number };
};

const ACTIVITY_SEGMENT: Record<BountyKind, string> = {
  challenge: "challenge",
  lab: "lab",
  quiz: "quiz",
};

export function describeBounty(bounty: Bounty): BountyView | undefined {
  const module = getLearningModule(bounty.ref);
  if (!module) return undefined;
  const lessonTitle = module.lesson.title;
  const shortTitle = lessonTitle.split(":")[0].trim();

  let title: string;
  let brief: string;
  if (bounty.kind === "challenge") {
    if (!module.challenge) return undefined;
    title = module.challenge.title;
    brief =
      "Submit a solution that passes every test, including the hidden ones.";
  } else if (bounty.kind === "lab") {
    const definition = getLab(bounty.ref);
    if (!definition) return undefined;
    title = definition.title;
    const goals = definition.goals.length;
    brief = `Run the lab to the end with all ${goals} goal${goals === 1 ? "" : "s"} met.`;
  } else {
    if (!module.quiz) return undefined;
    title = `Knowledge check: ${shortTitle}`;
    brief = `Pass the quiz with ${module.quiz.passingScore}% or better.`;
  }

  return {
    id: bounty.id,
    kind: bounty.kind,
    rank: bounty.rank,
    title,
    brief,
    lessonTitle,
    path: `${getLessonPath(bounty.ref)}/${ACTIVITY_SEGMENT[bounty.kind]}`,
    reward: { title: bounty.reward.title, points: REWARD_POINTS[bounty.rank] },
  };
}
