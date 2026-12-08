import type { RingSpec, SchematicSpec, SequenceSpec, TimelineSpec } from "../components/diagrams/schematic-types";

/**
 * Reviewed lesson diagrams (7.3, #85), redrawn from the kit's three seed SVGs
 * with the Schematic System. Each one was checked against its lesson's prose
 * and simulation steps (recorded in `reviewedAgainst`). They are not placed in
 * lessons yet: placement comes through presentation metadata (#97, #238).
 */
export type LessonDiagram =
  | { kind: "schematic"; spec: SchematicSpec; reviewedAgainst: readonly string[] }
  | { kind: "sequence"; spec: SequenceSpec; reviewedAgainst: readonly string[] }
  | { kind: "timeline"; spec: TimelineSpec; reviewedAgainst: readonly string[] }
  | { kind: "ring"; spec: RingSpec; reviewedAgainst: readonly string[] };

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

  "outbox-boundary": {
    kind: "schematic",
    reviewedAgainst: [
      "outbox-and-replay-safety: section 2 (the outbox; at-least-once, not exactly-once) and section 3 (replay-safe consumers)",
      "its simulation: commit then publish fails; event row in the same transaction; publisher sends and marks; crash before marking resends evt_123; billing deduplicates via processed_events",
    ],
    spec: {
      title: "The transactional outbox and where its boundary sits",
      description:
        "The handler updates the customer's email and inserts a CustomerUpdated row into outbox_events in one database transaction, so both commit or neither does; the row starts with published_at empty. The broker is outside that transaction. A separate publisher polls unpublished rows, sends each to the broker, then marks it published. If the publisher crashes after sending but before marking, it sends the same event again on restart, so delivery is at least once, not exactly once. Billing, the consumer, inserts the event id into processed_events and applies the change in one transaction of its own; a second delivery violates the primary key, rolls back, and is acknowledged and ignored.",
      width: 1000,
      height: 320,
      boundaries: [
        { label: "One database transaction", x: 160, y: 30, width: 220, height: 240 },
        { label: "One billing transaction", x: 760, y: 30, width: 220, height: 240 },
      ],
      nodes: [
        { id: "handler", label: "Update handler", kind: "service", x: 75, y: 150, width: 120 },
        { id: "customers", label: "customers\nnew email", kind: "database", x: 270, y: 95, width: 170 },
        { id: "outbox", label: "outbox_events\npublished_at NULL", kind: "database", x: 270, y: 210, width: 170 },
        { id: "publisher", label: "Publisher\npoll, send, mark", kind: "worker", x: 485, y: 210, width: 140 },
        { id: "broker", label: "Broker", kind: "queue", x: 655, y: 210, width: 120 },
        { id: "billing", label: "Billing consumer", kind: "service", x: 870, y: 95, width: 170 },
        { id: "processed", label: "processed_events\nduplicate: rollback", kind: "database", x: 870, y: 210, width: 170 },
      ],
      edges: [
        { from: "handler", to: "customers", label: "UPDATE", kind: "normal", labelAt: [150, 112] },
        { from: "handler", to: "outbox", label: "INSERT event", kind: "normal", labelAt: [140, 196] },
        { from: "outbox", to: "publisher", label: "unpublished", kind: "normal", labelAt: [385, 180] },
        { from: "publisher", to: "broker", label: "send, then mark", kind: "normal", labelAt: [570, 180] },
        { from: "publisher", to: "broker", label: "Crash before mark: sent again", kind: "retry", via: [[485, 272], [655, 272]], labelAt: [570, 296] },
        { from: "broker", to: "billing", label: "Deliver, at least once", kind: "normal", via: [[655, 95]], labelAt: [700, 80] },
        { from: "billing", to: "processed", label: "event id + effect", kind: "normal", labelAt: [870, 156] },
      ],
    },
  },

  "to-thread-ownership": {
    kind: "schematic",
    reviewedAgainst: [
      "to-thread: lesson text (the loop runs one thing at a time; cancelling the awaiting coroutine does not stop the thread; the executor is bounded)",
      "its simulation: legacy_read moves to worker-1; heartbeat and other requests continue; handler cancelled while worker-1 still runs; result discarded",
    ],
    spec: {
      title: "to_thread: who owns what",
      description:
        "Two places run code. The event loop is one thread: the handler, a 100 ms heartbeat and other requests all take turns on it. The default executor is a bounded pool of worker threads. The handler awaits to_thread(legacy_read), which runs the blocking read on worker-1, so the loop stays free and the heartbeat and other requests keep running. If the handler is cancelled, for example because the client disconnects, the cancellation never reaches the thread: Python cannot interrupt synchronous code, so legacy_read runs to completion and its result is discarded. When every worker thread is busy, new to_thread calls wait in the executor's queue.",
      width: 780,
      height: 330,
      boundaries: [
        { label: "Event loop: one thread", x: 20, y: 50, width: 320, height: 265 },
        { label: "Default executor: bounded thread pool", x: 440, y: 50, width: 320, height: 265 },
      ],
      nodes: [
        { id: "handler", label: "handler()\nawaits to_thread", kind: "service", x: 180, y: 105, width: 200 },
        { id: "heartbeat", label: "heartbeat\nticks every 100 ms", kind: "worker", x: 180, y: 195, width: 200 },
        { id: "others", label: "other requests\nkeep being served", kind: "service", x: 180, y: 270, width: 200 },
        { id: "worker", label: "worker-1\nlegacy_read(), blocking", kind: "worker", x: 600, y: 105, width: 220 },
        { id: "queued", label: "queued to_thread calls\nwait if all are busy", kind: "queue", x: 600, y: 235, width: 220 },
      ],
      edges: [
        { from: "handler", to: "worker", label: "to_thread(legacy_read)", kind: "normal", labelAt: [390, 98] },
        { from: "handler", to: "worker", label: "Cancel never stops the thread", kind: "inactive", via: [[180, 22], [600, 22]], labelAt: [390, 42] },
        { from: "worker", to: "handler", label: "Result; discarded if cancelled", kind: "failure", via: [[600, 143], [180, 143]], labelAt: [390, 162] },
        { from: "queued", to: "worker", label: "runs when a thread frees", kind: "normal", labelAt: [600, 175] },
      ],
    },
  },

  "bulkheads": {
    kind: "schematic",
    reviewedAgainst: [
      "tail-latency-and-isolation: section 2 (the bulkhead pattern; breaker vs bulkhead)",
      "its simulation: predictions take all 10 shared workers and starve observations; separate pools of 5 and 10 isolate them",
    ],
    spec: {
      title: "Bulkheads: one pool per kind of work",
      description:
        "The API sends two kinds of work to separate pools. Predictions, an expensive model call that has slowed to 5 seconds, get their own pool of 5 workers; when it is full, further predictions wait in their own queue. Observations, a 10 ms database read, get a separate pool of 10 workers. Because the pools are separate, slow predictions can only fill their own pool, and observations keep answering in 10 ms. With one shared pool of 10, twenty slow predictions would take every worker and a 10 ms observation would wait 5 seconds. A bulkhead limits how much capacity one kind of work can consume; it does not stop calls to an unhealthy dependency, which is a circuit breaker's job.",
      width: 760,
      height: 310,
      boundaries: [
        { label: "Bulkhead: predictions", x: 170, y: 30, width: 380, height: 120 },
        { label: "Bulkhead: observations", x: 170, y: 175, width: 380, height: 120 },
      ],
      nodes: [
        { id: "api", label: "API", kind: "service", x: 75, y: 162, width: 110 },
        { id: "predq", label: "prediction\nqueue", kind: "queue", x: 265, y: 95, width: 150 },
        { id: "predpool", label: "Prediction pool\n5 workers", kind: "worker", x: 455, y: 95, width: 150 },
        { id: "model", label: "Model service\nslow: 5 s per call", kind: "service", x: 660, y: 95, width: 170 },
        { id: "obspool", label: "Observation pool\n10 workers", kind: "worker", x: 455, y: 240, width: 150 },
        { id: "db", label: "Database\n10 ms read", kind: "database", x: 660, y: 240, width: 170 },
      ],
      edges: [
        { from: "api", to: "predq", label: "/predictions", kind: "normal", via: [[75, 95]], labelAt: [125, 85] },
        { from: "predq", to: "predpool", label: "slot frees", kind: "normal", labelAt: [360, 70] },
        { from: "predpool", to: "model", label: "call", kind: "normal", labelAt: [552, 70] },
        { from: "api", to: "obspool", label: "/observations", kind: "normal", via: [[75, 240]], labelAt: [260, 230] },
        { from: "obspool", to: "db", label: "query", kind: "normal", labelAt: [552, 215] },
      ],
    },
  },

  "cache-creek-bounds": {
    kind: "schematic",
    reviewedAgainst: [
      "cache-creek: sections 1 to 4 (herds, per-process vs global limits, pool exhaustion, cache stampedes; expiry jitter and an upstream cap)",
      "its simulation: stampede; bounded pool wait (1 s); coalescing (one query, 200 responses); cap of 3 concurrent fetches; admission control at 50 with 503 and Retry-After",
    ],
    spec: {
      title: "Cache Creek: a bound at every step",
      description:
        "A request passes five bounds. Admission control accepts at most 50 requests in flight; the rest get an immediate 503 with Retry-After, and clients retry with jitter. Accepted requests read the forecast cache, whose entries have jittered expiry times so they do not all expire together. On a miss, singleflight lets the first request fetch while the others for the same key await that one shared fetch. A fetch cap allows at most 3 fetches at once, so many different cold keys cannot empty the pool. The database pool has 3 connections and a 1 second wait limit: a request that cannot get a connection in time fails fast instead of hanging.",
      width: 640,
      height: 470,
      nodes: [
        { id: "clients", label: "Clients\n200 requests", kind: "client", x: 90, y: 170, width: 150 },
        { id: "shed", label: "503 + Retry-After;\njittered retries", kind: "outcome", x: 300, y: 50, width: 170 },
        { id: "admission", label: "Admission control\n50 in flight", kind: "service", x: 300, y: 170, width: 160 },
        { id: "cache", label: "Forecast cache\nTTL + jitter", kind: "cache", x: 510, y: 170, width: 150 },
        { id: "singleflight", label: "Singleflight\none shared fetch", kind: "service", x: 510, y: 300, width: 150 },
        { id: "cap", label: "Fetch cap\n3 at once", kind: "worker", x: 300, y: 300, width: 150 },
        { id: "pool", label: "DB pool: 3 conns\n1 s wait limit", kind: "database", x: 90, y: 300, width: 150 },
        { id: "timeout", label: "Fail fast\n(pool timeout)", kind: "outcome", x: 90, y: 420, width: 150 },
      ],
      edges: [
        { from: "clients", to: "admission", label: "requests", kind: "normal", labelAt: [195, 136] },
        { from: "admission", to: "shed", label: "Over 50: shed", kind: "failure", labelAt: [300, 112] },
        { from: "admission", to: "cache", label: "accepted", kind: "normal", labelAt: [405, 136] },
        { from: "cache", to: "singleflight", label: "miss", kind: "normal", labelAt: [510, 240] },
        { from: "singleflight", to: "cap", label: "one per key", kind: "normal", labelAt: [405, 266] },
        { from: "cap", to: "pool", label: "≤ 3 queries", kind: "normal", labelAt: [195, 266] },
        { from: "pool", to: "timeout", label: "No connection in 1 s", kind: "failure", labelAt: [90, 362] },
      ],
    },
  },

  "hash-ring-join": {
    kind: "ring",
    reviewedAgainst: [
      "data-distribution-and-repair: section 1 (each key belongs to the first node clockwise; a joining node takes only the keys between it and its neighbour; modulo reassigns almost every key; virtual nodes smooth balance)",
      "its simulation: modulo 4 to 5 moves 8,061 of 10,000 keys; the ring moves 1,673, all to n5, none between old nodes",
    ],
    spec: {
      title: "A node joins the hash ring",
      description:
        "Four nodes, n1 to n4, sit at points on a circle of hash values, and each key belongs to the first node clockwise from its own hash. A fifth node, n5, joins between n1 and n2. It takes over only the keys between n1 and itself, which until now belonged to n2. Every other key keeps its owner, and no key moves between the old nodes. In the lesson's simulation, 1,673 of 10,000 keys move, all of them to n5, close to the ideal fifth. With modulo partitioning, hash(key) % nodes, changing from 4 nodes to 5 moves 8,061 of 10,000 keys. The diagram shows one point per node; with virtual nodes, n5 takes many small arcs in the same way, which also evens out how many keys each node owns.",
      nodes: [
        { id: "n1", label: "n1", angle: 20 },
        { id: "n5", label: "n5 joins", angle: 65, joining: true },
        { id: "n2", label: "n2", angle: 110 },
        { id: "n3", label: "n3", angle: 200 },
        { id: "n4", label: "n4", angle: 290 },
      ],
      arcs: [
        { from: 290, to: 20, label: "n1's keys", kind: "owned" },
        { from: 20, to: 65, label: "Move to n5\n(were n2's)", kind: "moved" },
        { from: 65, to: 110, label: "n2 keeps", kind: "owned" },
        { from: 110, to: 200, label: "n3's keys", kind: "owned" },
        { from: 200, to: 290, label: "n4's keys", kind: "owned" },
      ],
      notes: [
        "Hash ring, n5 joins:",
        "1,673 of 10,000 keys move,",
        "all of them to n5.",
        "",
        "Modulo (hash % nodes), 4 to 5:",
        "8,061 of 10,000 keys move.",
        "",
        "One point per node shown.",
        "Virtual nodes do the same",
        "in many small arcs.",
      ],
    },
  },
};
