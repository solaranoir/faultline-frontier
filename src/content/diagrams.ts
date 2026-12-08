import type { SchematicSpec, SequenceSpec, TimelineSpec } from "../components/diagrams/schematic-types";

/**
 * Reviewed lesson diagrams (7.3, #85), redrawn from the kit's three seed SVGs
 * with the Schematic System. Each one was checked against its lesson's prose
 * and simulation steps (recorded in `reviewedAgainst`). They are not placed in
 * lessons yet: placement comes through presentation metadata (#97, #238).
 */
export type LessonDiagram =
  | { kind: "schematic"; spec: SchematicSpec; reviewedAgainst: readonly string[] }
  | { kind: "sequence"; spec: SequenceSpec; reviewedAgainst: readonly string[] }
  | { kind: "timeline"; spec: TimelineSpec; reviewedAgainst: readonly string[] };

export const lessonDiagrams: Readonly<Record<string, LessonDiagram>> = {
  "breaker-states": {
    kind: "schematic",
    reviewedAgainst: [
      "circuit-breaker-recovery: lesson text and the 'limit concurrent probes' callout",
      "sim-circuit-breaker: CLOSED → OPEN → HALF-OPEN → CLOSED",
    ],
    spec: {
      title: "Circuit breaker states",
      description:
        "Three states. Closed: calls pass through to the dependency and failures are counted. When failures reach the threshold, the breaker opens. Open: calls are rejected at once, without reaching the dependency. When the cooldown ends, it moves to half-open. Half-open: only a limited number of probe calls go through. If the probes succeed, the breaker closes again; if a probe fails, it opens again and the cooldown restarts.",
      width: 700,
      height: 260,
      nodes: [
        { id: "closed", label: "Closed\ncalls pass", kind: "state", x: 100, y: 135, width: 140 },
        { id: "open", label: "Open\nfails fast", kind: "state", x: 350, y: 135, width: 140 },
        { id: "half-open", label: "Half-open\nlimited probes", kind: "state", x: 600, y: 135, width: 140 },
      ],
      edges: [
        { from: "closed", to: "open", label: "Failures reach threshold", kind: "failure", labelAt: [225, 100] },
        { from: "open", to: "half-open", label: "Cooldown ends", kind: "normal", labelAt: [475, 100] },
        { from: "half-open", to: "open", label: "A probe fails", kind: "failure", via: [[600, 40], [350, 40]], labelAt: [475, 36] },
        { from: "half-open", to: "closed", label: "Probes succeed", kind: "normal", via: [[600, 225], [100, 225]], labelAt: [350, 221] },
      ],
    },
  },

  "phantom-post": {
    kind: "sequence",
    reviewedAgainst: [
      "duplicate-writes: lesson text and callouts",
      "sim-duplicate-writes: commit, lost response, retry with the same key, conflict, replayed 201",
    ],
    spec: {
      title: "The Phantom POST: a retry with an idempotency key",
      description:
        "In order: 1. The client sends a POST with idempotency key abc. 2. The API inserts the row and the database commits. 3. The database confirms one row. 4. The API's 201 response is lost on the way back. 5. The client times out and cannot tell whether the write happened. 6. The client retries the POST with the same key abc. 7. The API inserts with ON CONFLICT on the key, doing nothing on a conflict. 8. The database reports the key already exists, so no second row is written. 9. The API replays the original 201. There is still exactly one row.",
      participants: [
        { id: "client", label: "Client", kind: "client" },
        { id: "api", label: "API", kind: "service" },
        { id: "db", label: "Database", kind: "database" },
      ],
      messages: [
        { from: "client", to: "api", label: "POST, key abc", kind: "normal" },
        { from: "api", to: "db", label: "INSERT, commit", kind: "normal" },
        { from: "db", to: "api", label: "1 row committed", kind: "normal" },
        { from: "api", to: "client", label: "201 lost in transit", kind: "failure" },
        { from: "client", to: "client", label: "Timeout: outcome unknown", kind: "failure" },
        { from: "client", to: "api", label: "Retry POST, same key abc", kind: "retry" },
        { from: "api", to: "db", label: "INSERT ON CONFLICT (key) DO NOTHING", kind: "normal" },
        { from: "db", to: "api", label: "Key exists: 0 rows", kind: "normal" },
        { from: "api", to: "client", label: "Original 201 replayed", kind: "normal" },
      ],
    },
  },

  "fallback-decision": {
    kind: "schematic",
    reviewedAgainst: [
      "graceful-degradation: lesson text and callouts (stale flag and age; no cache means the error propagates)",
      "sim-graceful-degradation: the dashboard serves a stale forecast; payment authorization fails closed",
    ],
    spec: {
      title: "Degrade or fail closed?",
      description:
        "When a dependency is unavailable, the choice depends on what the data is for. For optional data, such as a dashboard forecast, serve the cached copy marked as stale, with the time it was fetched; if there is no cached copy, return the error rather than inventing data. For a correctness-critical decision, such as authorizing a payment, refuse and fail closed, and say why.",
      width: 660,
      height: 340,
      nodes: [
        { id: "down", label: "Dependency\nunavailable", kind: "decision", x: 330, y: 60, width: 180 },
        { id: "stale", label: "Serve cached copy,\nmarked stale + time", kind: "outcome", x: 160, y: 190, width: 200 },
        { id: "refuse", label: "Refuse and fail\nclosed, say why", kind: "outcome", x: 500, y: 190, width: 200 },
        { id: "error", label: "Return the error;\nnever invent data", kind: "outcome", x: 160, y: 300, width: 200 },
      ],
      edges: [
        { from: "down", to: "stale", label: "Optional data", kind: "normal", labelAt: [210, 116] },
        { from: "down", to: "refuse", label: "Correctness-critical", kind: "normal", labelAt: [460, 116] },
        { from: "stale", to: "error", label: "No cached copy", kind: "failure", labelAt: [160, 252] },
      ],
    },
  },

  "delivery-gaps": {
    kind: "timeline",
    reviewedAgainst: [
      "what-happened-vs-known: mission text (commit, delivery and replica visibility are separate events)",
      "its simulation: committed, delivered but unrecorded, sent again, read-your-writes via token 42, replica catches up",
    ],
    spec: {
      title: "What happened vs what is known",
      description:
        "Five moments, in order. 1. The primary commits observation 123 and its outbox event together, and returns token 42; the replica has applied only up to position 40. 2. The broker acknowledges the event and the consumer processes it, but the publisher crashes before marking it published, so the outbox still says unpublished. 3. The publisher restarts and sends the event again; the consumer finds it in processed_events and changes nothing. 4. The client reads with token 42; the replica is still at position 40, so the router sends the read to the primary, which returns the observation. 5. The replica applies position 42, and every read path agrees. Committing, delivering, and becoming visible on a replica are separate events, and each component knows only some of them.",
      lanes: [
        { id: "primary", label: "Primary" },
        { id: "outbox", label: "Outbox row" },
        { id: "broker", label: "Broker" },
        { id: "consumer", label: "Consumer" },
        { id: "replica", label: "Replica" },
      ],
      moments: ["Commit", "Delivered", "Sent again", "Read, token 42", "Caught up"],
      marks: [
        { lane: "primary", at: 0, label: "Commits row +\noutbox event", kind: "event" },
        { lane: "outbox", at: 0, label: "Unpublished", kind: "observation" },
        { lane: "replica", at: 0, label: "At position 40", kind: "observation" },
        { lane: "broker", at: 1, label: "Acknowledges\nthe event", kind: "event" },
        { lane: "consumer", at: 1, label: "Processes\nobservation 123", kind: "event" },
        { lane: "outbox", at: 1, label: "Still says\nunpublished", kind: "observation" },
        { lane: "broker", at: 2, label: "Delivers again", kind: "event" },
        { lane: "consumer", at: 2, label: "Already processed:\nno change", kind: "observation" },
        { lane: "primary", at: 3, label: "Serves the read", kind: "event" },
        { lane: "replica", at: 3, label: "Still at 40:\nskipped", kind: "observation" },
        { lane: "replica", at: 4, label: "Applies 42", kind: "event" },
      ],
    },
  },

  "expiring-lease": {
    kind: "timeline",
    reviewedAgainst: [
      "expiring-claim: mission text (GC pause, expiry, takeover, fencing at the storage)",
      "its simulation: renewals to 16 s, pause at 6.5 s, exclusive expiry at 16 s, B gets token 2, A's token-1 write rejected at 46 s",
    ],
    spec: {
      title: "The expiring lease: A pauses, B takes over",
      description:
        "Four moments, in order. 1. At 6 s worker A renews its lease, which now expires at 16 s. 2. At 6.5 s A enters a long garbage-collection pause; it still believes it owns the forecast, and the lease keeps counting down. 3. At exactly 16 s the lease expires; worker B acquires it with token 2 and writes a forecast, so the storage's newest token is 2. 4. At 46 s A resumes, unaware of its pause, and writes with token 1; the storage rejects it because token 1 is older than token 2, so B's forecast survives. A cannot notice its own pause: only the storage-side check is reliable.",
      lanes: [
        { id: "a", label: "Worker A" },
        { id: "lease", label: "Lease" },
        { id: "b", label: "Worker B" },
        { id: "storage", label: "Storage" },
      ],
      moments: ["6 s", "6.5 s", "16 s", "46 s"],
      marks: [
        { lane: "a", at: 0, label: "Renews,\ntoken 1", kind: "event" },
        { lane: "lease", at: 0, label: "Expires at 16 s", kind: "observation" },
        { lane: "a", at: 1, label: "GC pause begins", kind: "event" },
        { lane: "a", at: 2, label: "Still believes\nit owns the lease", kind: "observation" },
        { lane: "lease", at: 2, label: "Expires", kind: "event" },
        { lane: "b", at: 2, label: "Acquires,\ntoken 2; writes", kind: "event" },
        { lane: "storage", at: 2, label: "Newest token: 2", kind: "observation" },
        { lane: "a", at: 3, label: "Wakes, writes\nwith token 1", kind: "event" },
        { lane: "storage", at: 3, label: "Rejects: 1 < 2", kind: "event" },
      ],
    },
  },
};
