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
      "circuit-breaker-recovery: sections 2 (states and transitions), 3 (worked example) and 4 (one probe at a time); re-checked after the #288 rewrite",
      "sim-circuit-breaker (#288): opens at the threshold, fails fast, a failed probe reopens it, a successful probe closes it",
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
      "duplicate-writes (#290): sections 1-5 (keys, fingerprints, ON CONFLICT DO NOTHING with RETURNING, replay) and record_observation()",
      "sim-duplicate-writes: commit, lost response, retry with the same key, conflict, replayed 201",
    ],
    spec: {
      title: "The Phantom POST: a retry with an idempotency key",
      description:
        "In order: 1. The client sends a POST with idempotency key abc. 2. The API inserts the row and the database commits. 3. The database confirms one row. 4. The API's 201 response is lost on the way back. 5. The client times out and cannot tell whether the write happened. 6. The client retries the POST with the same key abc. 7. The API inserts with ON CONFLICT on the key, doing nothing on a conflict. 8. The database reports the key already exists and returns no row, so no second row is written. 9. The API reads the original row, finds the same request fingerprint, and replays the original 201 with the same ID. There is still exactly one row.",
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
        { from: "db", to: "api", label: "Key exists: no row returned", kind: "normal" },
        { from: "api", to: "client", label: "Same request: original 201 replayed", kind: "normal" },
      ],
    },
  },

  "fallback-decision": {
    kind: "schematic",
    reviewedAgainst: [
      "graceful-degradation (#292): sections 1-5 (policy per operation, maximum staleness, eligible failures, fresh/stale/unavailable, fail closed) and get_forecast()",
      "sim-graceful-degradation: the dashboard serves a stale forecast; payment authorization fails closed",
    ],
    spec: {
      title: "Degrade or fail closed?",
      description:
        "A call to a dependency has failed, and the choice depends on what the data is for. For a correctness-critical decision, such as authorizing a payment, refuse and fail closed, and say why. For optional data, such as a dashboard forecast, first ask whether the failure is an outage: a timeout, a server error or an open circuit breaker. If it is not, for example a rejected API key, raise the error and do not fall back. If it is, check the cached copy. If it is within the maximum staleness, serve it marked stale with its original fetch time. If it has expired or there is none, report the data as unavailable rather than inventing it.",
      width: 820,
      height: 450,
      nodes: [
        { id: "down", label: "Dependency call\nfailed", kind: "decision", x: 410, y: 50, width: 180 },
        { id: "refuse", label: "Refuse and fail\nclosed, say why", kind: "outcome", x: 680, y: 165, width: 200 },
        { id: "eligible", label: "An outage, not a bug?\ntimeout, 5xx, open", kind: "decision", x: 410, y: 165, width: 220 },
        { id: "raise", label: "Raise the error;\nno fallback", kind: "outcome", x: 140, y: 280, width: 200 },
        { id: "usable", label: "Cached copy within\nmax staleness?", kind: "decision", x: 410, y: 280, width: 220 },
        { id: "unavailable", label: "Report unavailable;\nnever invent data", kind: "outcome", x: 680, y: 395, width: 200 },
        { id: "stale", label: "Serve it, marked stale\nwith original time", kind: "outcome", x: 410, y: 395, width: 220 },
      ],
      edges: [
        { from: "down", to: "refuse", label: "Correctness-critical", kind: "normal", via: [[680, 50]], labelAt: [590, 40] },
        { from: "down", to: "eligible", label: "Optional data", kind: "normal", labelAt: [410, 107] },
        { from: "eligible", to: "raise", label: "No: surface it", kind: "failure", via: [[140, 165]], labelAt: [220, 155] },
        { from: "eligible", to: "usable", label: "Yes", kind: "normal", labelAt: [410, 222] },
        { from: "usable", to: "stale", label: "Within the limit", kind: "normal", labelAt: [410, 337] },
        { from: "usable", to: "unavailable", label: "Expired or missing", kind: "failure", via: [[680, 280]], labelAt: [600, 270] },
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
      "outbox-and-replay-safety, the issue 329 lab: sections 1 (two boundaries and a gap) and 3 (decisions that make it hold)",
      "sim-outbox-and-replay-safety-01: producer boundary holds, refused send, crash after the broker accepted e2, consumer failure and duplicates, the business total",
    ],
    spec: {
      title: "The observation relay and where its boundaries sit",
      description:
        "The producer handler inserts the observation and an ObservationReceived row into the outbox in one producer transaction, so both commit or neither does; the row starts unpublished. The broker is outside every transaction. The relay reads unpublished rows in order, sends each to the broker, then marks it published. If the relay crashes after sending but before marking, it sends the same event, with the same event id, again on restart, so delivery is at least once. The weather desk's consumer runs its own transaction on its own database: it records the event id and the observation id and adds to the station's tally together. A repeated delivery finds its marker and changes nothing.",
      width: 900,
      height: 320,
      boundaries: [
        { label: "One producer transaction", x: 160, y: 30, width: 190, height: 240 },
        { label: "One consumer transaction", x: 690, y: 30, width: 200, height: 240 },
      ],
      nodes: [
        { id: "handler", label: "Producer handler", kind: "service", x: 60, y: 150, width: 110 },
        { id: "observations", label: "observations\nnew row", kind: "database", x: 255, y: 95, width: 160 },
        { id: "outbox", label: "outbox\npublished_at NULL", kind: "database", x: 255, y: 210, width: 160 },
        { id: "relay", label: "Relay\nsend, then mark", kind: "worker", x: 445, y: 210, width: 130 },
        { id: "broker", label: "Broker", kind: "queue", x: 600, y: 210, width: 110 },
        { id: "consumer", label: "Weather desk consumer", kind: "service", x: 790, y: 95, width: 170 },
        { id: "processed", label: "markers + tally\nrepeat: no change", kind: "database", x: 790, y: 210, width: 170 },
      ],
      edges: [
        { from: "handler", to: "observations", label: "INSERT", kind: "normal", labelAt: [118, 100] },
        { from: "handler", to: "outbox", label: "INSERT event", kind: "normal", labelAt: [118, 207] },
        { from: "outbox", to: "relay", label: "unpublished", kind: "normal", labelAt: [358, 180] },
        { from: "relay", to: "broker", label: "send, then mark", kind: "normal", labelAt: [522, 180] },
        { from: "relay", to: "broker", label: "Crash before mark: sent again", kind: "retry", via: [[445, 272], [600, 272]], labelAt: [522, 296] },
        { from: "broker", to: "consumer", label: "Deliver, at least once", kind: "normal", via: [[600, 95]], labelAt: [625, 80] },
        { from: "consumer", to: "processed", label: "ids + tally", kind: "normal", labelAt: [790, 156] },
      ],
    },
  },

  "report-snapshot": {
    kind: "timeline",
    reviewedAgainst: [
      "isolation-and-invariants (issue 329): section 2 (read anomalies) and its report example (two SELECTs without a transaction, then inside one)",
      "sim-isolation-and-invariants, steps mixed-report and snapshot-report",
    ],
    spec: {
      title: "One report, two moments",
      description:
        "Two versions of the end-of-day report run side by side over a table holding 3 payouts totalling $30. 1. Both count the payouts and see 3; the second version has opened a read transaction first. 2. A clerk commits a $5 payout. 3. Both total the payouts. The version without a transaction sees the new row and reads $35; the version inside the transaction still reads its snapshot, $30. 4. The first version reports 3 payouts totalling $35, a state that never existed. The second reports 3 payouts totalling $30, which was true at the moment its transaction began.",
      lanes: [
        { id: "plain", label: "Report, no transaction" },
        { id: "clerk", label: "Clerk" },
        { id: "snapshot", label: "Report in one transaction" },
      ],
      moments: ["Count", "Clerk commits", "Total", "Result"],
      marks: [
        { lane: "plain", at: 0, label: "count: 3", kind: "event" },
        { lane: "snapshot", at: 0, label: "BEGIN; count: 3", kind: "event" },
        { lane: "clerk", at: 1, label: "Pays $5,\ncommits", kind: "event" },
        { lane: "plain", at: 2, label: "total: $35", kind: "event" },
        { lane: "snapshot", at: 2, label: "total: $30\n(snapshot)", kind: "event" },
        { lane: "plain", at: 3, label: "3 payouts, $35:\nnever true", kind: "observation" },
        { lane: "snapshot", at: 3, label: "3 payouts, $30:\nconsistent", kind: "observation" },
      ],
    },
  },

  "lost-update-ledger": {
    kind: "timeline",
    reviewedAgainst: [
      "isolation-and-invariants (issue 329): section 4 (the lost update, measured properly) and its two-connection example",
      "sim-isolation-and-invariants, steps both-read and lost-update",
    ],
    spec: {
      title: "Two $80 drafts against $100",
      description:
        "Five moments, in order. 1. Clerk A reads the balance: $100. 2. Clerk B reads it too: $100, so both checks pass. 3. A writes a balance of $20 and records an $80 payout. 4. B writes a balance of $20, computed from its stale read, and records another $80 payout. The balance says $20. 5. The audit adds the payouts to the balance: $160 plus $20 is $180, not the $100 deposited. Every statement succeeded; only the recorded payouts reveal the lost update.",
      lanes: [
        { id: "a", label: "Clerk A" },
        { id: "b", label: "Clerk B" },
        { id: "balance", label: "Balance row" },
        { id: "ledger", label: "Payouts" },
      ],
      moments: ["A reads", "B reads", "A writes", "B writes", "Audit"],
      marks: [
        { lane: "a", at: 0, label: "Reads $100", kind: "event" },
        { lane: "balance", at: 0, label: "$100", kind: "observation" },
        { lane: "b", at: 1, label: "Reads $100", kind: "event" },
        { lane: "a", at: 2, label: "Sets $20,\npays $80", kind: "event" },
        { lane: "ledger", at: 2, label: "$80 paid", kind: "observation" },
        { lane: "b", at: 3, label: "Sets $20,\npays $80", kind: "event" },
        { lane: "balance", at: 3, label: "$20", kind: "observation" },
        { lane: "ledger", at: 3, label: "$160 paid", kind: "observation" },
        { lane: "ledger", at: 4, label: "$160 + $20\nis not $100", kind: "observation" },
      ],
    },
  },

  "dual-write": {
    kind: "sequence",
    reviewedAgainst: [
      "transactional-outbox (issue 329): section 1 (the dual write) and its example",
      "sim-transactional-outbox, step dual-write",
    ],
    spec: {
      title: "The dual write: commit, then publish",
      description:
        "In order: 1. The handler inserts the observation and the database commits. 2. The database confirms the commit. 3. The handler publishes ObservationReceived to the broker. 4. The broker is restarting and the call fails with ConnectionError. 5. The handler reports the error, but nothing durable records that the event is still owed. 6. The weather desk never hears about the observation, although it is in the database.",
      participants: [
        { id: "handler", label: "Handler", kind: "service" },
        { id: "db", label: "Ledger database", kind: "database" },
        { id: "broker", label: "Broker", kind: "queue" },
        { id: "desk", label: "Weather desk", kind: "service" },
      ],
      messages: [
        { from: "handler", to: "db", label: "INSERT observation, commit", kind: "normal" },
        { from: "db", to: "handler", label: "Committed", kind: "normal" },
        { from: "handler", to: "broker", label: "Publish ObservationReceived", kind: "failure" },
        { from: "broker", to: "handler", label: "ConnectionError: restarting", kind: "failure" },
        { from: "handler", to: "handler", label: "Nothing records the owed event", kind: "failure" },
        { from: "desk", to: "desk", label: "Never hears of it", kind: "failure" },
      ],
    },
  },

  "outbox-crash": {
    kind: "timeline",
    reviewedAgainst: [
      "transactional-outbox (issue 329): sections 3 (send, then mark) and 4 (the crash nobody can order away), and the crash test",
      "sim-transactional-outbox, step crash-after-send",
    ],
    spec: {
      title: "A crash between send and mark",
      description:
        "Five moments, in order. 1. The observation and its outbox row commit together; the row holds event id e2 and is unpublished. 2. The publisher sends e2 and the broker stores and acknowledges it. 3. The publisher is killed before its UPDATE marking e2 published commits, so the row still says unpublished. 4. The restarted publisher finds e2 pending and sends it again, with the same event id; the broker stores a second copy. 5. The row is marked published, and the consumer receives e2 twice. No order of send and mark avoids this; the consumer has to absorb the duplicate.",
      lanes: [
        { id: "outbox", label: "Outbox row" },
        { id: "publisher", label: "Publisher" },
        { id: "broker", label: "Broker" },
        { id: "consumer", label: "Consumer" },
      ],
      moments: ["Commit", "Send", "Killed", "Restart", "Delivered"],
      marks: [
        { lane: "outbox", at: 0, label: "e2, unpublished", kind: "observation" },
        { lane: "publisher", at: 1, label: "Sends e2", kind: "event" },
        { lane: "broker", at: 1, label: "Stores e2, acks", kind: "event" },
        { lane: "publisher", at: 2, label: "Killed before\nmarking", kind: "event" },
        { lane: "outbox", at: 2, label: "Still\nunpublished", kind: "observation" },
        { lane: "publisher", at: 3, label: "Sends e2 again", kind: "event" },
        { lane: "broker", at: 3, label: "Stores a\nsecond e2", kind: "event" },
        { lane: "outbox", at: 4, label: "Published", kind: "observation" },
        { lane: "consumer", at: 4, label: "Gets e2 twice,\nsame event id", kind: "observation" },
      ],
    },
  },

  "ack-timing": {
    kind: "sequence",
    reviewedAgainst: [
      "replay-safe-consumers (issue 329): section 5 (when to acknowledge) and its acknowledgement example",
      "sim-replay-safe-consumers, step ack-after-commit",
    ],
    spec: {
      title: "Acknowledge after the commit",
      description:
        "In order: 1. The broker delivers event e3. 2. The consumer inserts the e3 marker, the observation id and the tally change, and commits them in one transaction. 3. The database confirms the commit. 4. The consumer is killed before it acknowledges e3. 5. Because e3 was never acknowledged, the broker delivers it again. 6. The consumer's insert of the e3 marker conflicts and changes no row. 7. The consumer treats it as a duplicate and changes nothing. 8. It acknowledges e3. The observation is counted once.",
      participants: [
        { id: "broker", label: "Broker", kind: "queue" },
        { id: "consumer", label: "Consumer", kind: "service" },
        { id: "db", label: "Consumer database", kind: "database" },
      ],
      messages: [
        { from: "broker", to: "consumer", label: "Deliver e3", kind: "normal" },
        { from: "consumer", to: "db", label: "Marker + count + tally, commit", kind: "normal" },
        { from: "db", to: "consumer", label: "Committed", kind: "normal" },
        { from: "consumer", to: "consumer", label: "Killed before the ack", kind: "failure" },
        { from: "broker", to: "consumer", label: "Redeliver e3: never acked", kind: "retry" },
        { from: "consumer", to: "db", label: "INSERT e3 ON CONFLICT DO NOTHING", kind: "normal" },
        { from: "db", to: "consumer", label: "0 rows: a duplicate", kind: "normal" },
        { from: "consumer", to: "broker", label: "Ack e3", kind: "normal" },
      ],
    },
  },

  "attribute-lookup": {
    kind: "schematic",
    reviewedAgainst: [
      "descriptors (issue 329): sections 1 (how attribute access works) and 2 (descriptors and precedence) and their examples",
      "sim-descriptors, steps non-data and data-descriptor",
    ],
    spec: {
      title: "Reading obj.attr: who answers?",
      description:
        "Reading an attribute on an instance asks three questions in order. First: does the class (or a base class) hold a data descriptor of that name, one that defines __set__ or __delete__? If so, its __get__ answers, even if the instance's __dict__ has an entry of the same name. If not: does the instance's __dict__ have the name? If so, that value is used. If not: is the name found on the class at all? A non-data descriptor, such as a function, answers through its __get__, and a plain class attribute is returned as it is. If the name is nowhere, the result is AttributeError, or __getattr__ if the class defines it. Assignment is simpler: a data descriptor's __set__ runs if there is one; otherwise the value goes into the instance's __dict__.",
      width: 820,
      height: 450,
      nodes: [
        { id: "data", label: "Data descriptor\non the class?", kind: "decision", x: 410, y: 50, width: 200 },
        { id: "get", label: "Its __get__ answers;\ninstance dict ignored", kind: "outcome", x: 680, y: 165, width: 220 },
        { id: "inst", label: "Name in the\ninstance __dict__?", kind: "decision", x: 410, y: 165, width: 200 },
        { id: "own", label: "Use the\ninstance's value", kind: "outcome", x: 140, y: 280, width: 180 },
        { id: "cls", label: "Found on the class\nor a base?", kind: "decision", x: 410, y: 280, width: 200 },
        { id: "missing", label: "AttributeError\n(or __getattr__)", kind: "outcome", x: 680, y: 395, width: 200 },
        { id: "found", label: "Non-data: __get__;\nplain: the value", kind: "outcome", x: 410, y: 395, width: 200 },
      ],
      edges: [
        { from: "data", to: "get", label: "Yes", kind: "normal", via: [[680, 50]], labelAt: [590, 40] },
        { from: "data", to: "inst", label: "No", kind: "normal", labelAt: [410, 107] },
        { from: "inst", to: "own", label: "Yes", kind: "normal", via: [[140, 165]], labelAt: [220, 155] },
        { from: "inst", to: "cls", label: "No", kind: "normal", labelAt: [410, 222] },
        { from: "cls", to: "found", label: "Yes", kind: "normal", labelAt: [410, 337] },
        { from: "cls", to: "missing", label: "No", kind: "failure", via: [[680, 280]], labelAt: [600, 270] },
      ],
    },
  },

  "fixture-lifecycle": {
    kind: "sequence",
    reviewedAgainst: [
      "pytest-fixtures (issue 329): sections 1 (the lifecycle of a yield fixture) and 2 (what \"always\" really means) and the ExitStack example",
      "sim-pytest-fixtures, steps normal-teardown, setup-fails and exit-stack",
    ],
    spec: {
      title: "Setup, test, teardown, and the setup that fails",
      description:
        "In order: 1. pytest runs the db fixture's setup, which opens the database. 2. It runs the broker fixture's setup, which depends on db. 3. The test runs with both and fails an assertion. 4. pytest resumes broker after its yield, stopping the broker first. 5. Then it resumes db after its yield, closing the database: teardown runs in reverse, even though the test failed. 6. On another run, a combined fixture opens the database and then fails to start the broker, before reaching yield. 7. The code after yield never runs; only a cleanup registered earlier, for example with ExitStack, closes the database.",
      participants: [
        { id: "pytest", label: "pytest", kind: "client" },
        { id: "db", label: "db fixture", kind: "database" },
        { id: "broker", label: "broker fixture", kind: "queue" },
        { id: "test", label: "Test", kind: "service" },
      ],
      messages: [
        { from: "pytest", to: "db", label: "Setup: open database", kind: "normal" },
        { from: "pytest", to: "broker", label: "Setup: start broker", kind: "normal" },
        { from: "pytest", to: "test", label: "Run: assertion fails", kind: "failure" },
        { from: "pytest", to: "broker", label: "Teardown: stop broker", kind: "normal" },
        { from: "pytest", to: "db", label: "Teardown: close database", kind: "normal" },
        { from: "broker", to: "broker", label: "Next run: fails before yield", kind: "failure" },
        { from: "pytest", to: "db", label: "Registered cleanup closes db", kind: "retry" },
      ],
    },
  },

  "to-thread-ownership": {
    kind: "schematic",
    reviewedAgainst: [
      "to-thread (#291): sections 1-3 (cancellation stops queued calls, not running ones; bounded workers, unbounded queue) and the corrected warning",
      "its simulation: legacy_read moves to worker-1; heartbeat and other requests continue; handler cancelled while worker-1 still runs; result discarded",
    ],
    spec: {
      title: "to_thread: who owns what",
      description:
        "Two places run code. The event loop is one thread: the handler, a 100 ms heartbeat and other requests all take turns on it. The default executor is a bounded pool of worker threads. The handler awaits to_thread(legacy_read), which runs the blocking read on worker-1, so the loop stays free and the heartbeat and other requests keep running. If the handler is cancelled, for example because the client disconnects, the cancellation cannot reach a read that is already running: Python cannot interrupt synchronous code, so legacy_read runs to completion and its result is discarded. When every worker thread is busy, new to_thread calls wait in the executor's queue, which has no size limit; cancelling a call that is still queued does remove it.",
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
        { id: "queued", label: "queued calls (no limit)\ncancel removes them", kind: "queue", x: 600, y: 235, width: 220 },
      ],
      edges: [
        { from: "handler", to: "worker", label: "to_thread(legacy_read)", kind: "normal", labelAt: [390, 98] },
        { from: "handler", to: "worker", label: "Cancel can't stop a running call", kind: "inactive", via: [[180, 22], [740, 22], [740, 105]], labelAt: [430, 42] },
        { from: "worker", to: "handler", label: "Result; discarded if cancelled", kind: "failure", via: [[600, 143], [180, 143]], labelAt: [390, 162] },
        { from: "queued", to: "worker", label: "runs when a thread frees", kind: "normal", labelAt: [600, 175] },
      ],
    },
  },

  "retry-amplification": {
    kind: "schematic",
    reviewedAgainst: [
      "controlling-downstream-work (#285): section 1 (Edge Proxy, API Gateway and Propagation Service each retry 3 times: 3 x 3 x 3 = 27 calls) and its code and tests (27 without a budget; 3 with RetryBudget(retries=2))",
      "its simulation: 3 layers x 3 attempts = 27 downstream calls; a budget of 2 retries shared by all layers",
    ],
    spec: {
      title: "Retry amplification, and a shared budget",
      description:
        "Two copies of the same path, with the Solar Data API down so every call to it fails. One user request goes to the Edge Proxy, which calls the API Gateway, which calls the Propagation Service, which calls the Solar Data API. Left, every layer retries: the Edge Proxy makes 3 calls to the Gateway, each of those makes 3 calls to Propagation, 9 in all, and each of those makes 3 calls to the Solar Data API, so 27 calls hit the failing API for one request. Right, the request carries one RetryBudget of 2 retries shared by every layer, and first attempts are free. The Propagation Service tries once and spends both retries, so the Solar Data API gets 3 calls; when the failure reaches the Gateway and the Edge Proxy, the budget is empty, so each makes only its single call. One request costs 3 calls instead of 27.",
      width: 760,
      height: 520,
      boundaries: [
        { label: "Every layer retries: 27 calls", x: 20, y: 40, width: 340, height: 465 },
        { label: "Shared budget of 2 retries: 3 calls", x: 400, y: 40, width: 340, height: 465 },
      ],
      nodes: [
        { id: "user-a", label: "User\n1 request", kind: "client", x: 190, y: 100, width: 180 },
        { id: "edge-a", label: "Edge Proxy\n3 attempts", kind: "service", x: 190, y: 190, width: 180 },
        { id: "gateway-a", label: "API Gateway\n3 attempts", kind: "service", x: 190, y: 280, width: 180 },
        { id: "prop-a", label: "Propagation Service\n3 attempts", kind: "service", x: 190, y: 370, width: 180 },
        { id: "solar-a", label: "Solar Data API\ndown: every call fails", kind: "service", x: 190, y: 460, width: 180 },
        { id: "user-b", label: "User\n1 request", kind: "client", x: 570, y: 100, width: 180 },
        { id: "edge-b", label: "Edge Proxy\nbudget empty: no retry", kind: "service", x: 570, y: 190, width: 180 },
        { id: "gateway-b", label: "API Gateway\nbudget empty: no retry", kind: "service", x: 570, y: 280, width: 180 },
        { id: "prop-b", label: "Propagation Service\nspends both retries", kind: "service", x: 570, y: 370, width: 180 },
        { id: "solar-b", label: "Solar Data API\ndown: every call fails", kind: "service", x: 570, y: 460, width: 180 },
      ],
      edges: [
        { from: "user-a", to: "edge-a", label: "1 request", kind: "normal", labelAt: [255, 150] },
        { from: "edge-a", to: "gateway-a", label: "3 calls", kind: "retry", labelAt: [255, 240] },
        { from: "gateway-a", to: "prop-a", label: "3 × 3 = 9 calls", kind: "retry", labelAt: [275, 330] },
        { from: "prop-a", to: "solar-a", label: "3 × 3 × 3 = 27 calls", kind: "retry", labelAt: [285, 420] },
        { from: "user-b", to: "edge-b", label: "1 request", kind: "normal", labelAt: [635, 150] },
        { from: "edge-b", to: "gateway-b", label: "1 call", kind: "normal", labelAt: [625, 240] },
        { from: "gateway-b", to: "prop-b", label: "1 call", kind: "normal", labelAt: [625, 330] },
        { from: "prop-b", to: "solar-b", label: "1 try + 2 retries = 3 calls", kind: "retry", labelAt: [660, 420] },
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
      "fifth-outpost (issue 324): sections 1 to 3, placed at section 2 (each key belongs to the first point at or after it, clockwise; a joining node takes only the keys between its points and their predecessors; modulo reassigns almost every key; virtual nodes smooth balance) and test_ex3_invariants.py",
      "sim-fifth-outpost: steps modulo and ring (modulo 4 to 5 moves 8,061 of 10,000 keys; the ring moves 1,673, all to n5, none between old nodes)",
    ],
    spec: {
      title: "A node joins the hash ring",
      description:
        "Four nodes, n1 to n4, sit at points on a circle of hash values, and each key belongs to the first node point at or after its own position, clockwise. A fifth node, n5, joins between n1 and n2. It takes over only the keys between n1 and itself, which until now belonged to n2. Every other key keeps its owner, and no key moves between the old nodes. In the lesson's simulation, 1,673 of 10,000 keys move, all of them to n5, close to the ideal fifth. With modulo partitioning, hash(key) % nodes, changing from 4 nodes to 5 moves 8,061 of 10,000 keys. The diagram shows one point per node; with virtual nodes, n5 takes many small arcs in the same way, which also evens out how many keys each node owns.",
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

  "hot-partition": {
    kind: "schematic",
    reviewedAgainst: [
      "crowded-claim (issue 343): section 1 (keys, partitions and workers; worker p % workers owns partition p; the drain model at 1,000 events per second), workload.py and test_ex1_ceiling.py",
      "sim-crowded-claim: steps hot and more-workers (partition 6 holds 47,985 events; 47.985 s with 8 or 16 workers; 8 workers idle)",
    ],
    spec: {
      title: "One hot key sets the ceiling",
      description:
        "100,000 observations, partitioned by callsign into 8 partitions. One callsign, KK7QEA, sends 40,260 of them, and every one lands in partition 6, which also holds a share of other callsigns: 47,985 events in all. The other 59,740 events, from about 2,000 callsigns, spread over the remaining seven partitions, between 6,624 and 8,407 each. Each partition is consumed by one worker. In the drain model, at 1,000 events per second, the worker on partition 6 needs 47.985 seconds, while the other seven need 8.407 seconds at most. With 16 workers, the extra 8 have no partition to consume and sit idle, so the drain time stays at 47.985 seconds.",
      width: 760,
      height: 320,
      nodes: [
        { id: "hot", label: "KK7QEA\n40,260 events", kind: "client", x: 110, y: 80, width: 160 },
        { id: "rest", label: "~2,000 other callsigns\n59,740 events", kind: "client", x: 110, y: 210, width: 180 },
        { id: "p6", label: "Partition 6\n47,985 events", kind: "queue", x: 380, y: 80, width: 190 },
        { id: "others", label: "7 other partitions\n6,624 to 8,407 each", kind: "queue", x: 380, y: 210, width: 190 },
        { id: "w6", label: "1 worker\n47.985 s", kind: "worker", x: 650, y: 80, width: 150 },
        { id: "w-rest", label: "7 workers\n8.407 s at most", kind: "worker", x: 650, y: 210, width: 150 },
        { id: "idle", label: "Workers 9 to 16\nidle", kind: "outcome", x: 650, y: 285, width: 150 },
      ],
      edges: [
        { from: "hot", to: "p6", label: "Every event", kind: "normal" },
        { from: "rest", to: "others", label: "Most events", kind: "normal" },
        { from: "rest", to: "p6", label: "Some", kind: "normal", labelAt: [245, 150] },
        { from: "p6", to: "w6", label: "One owner", kind: "normal" },
        { from: "others", to: "w-rest", label: "One owner each", kind: "normal" },
      ],
    },
  },

  "expand-contract-phases": {
    kind: "schematic",
    reviewedAgainst: [
      "rebuilding-the-bridge (issue 343): sections 2 (one authoritative column per phase; compatible versions) and 3 (gates and rollback), migration.py and test_ex2_matrix.py",
      "sim-rebuilding-the-bridge: steps expand, gate, write-cutover and contract",
    ],
    spec: {
      title: "Renaming signal_db: six phases and their gates",
      description:
        "Six phases, each listing the application versions that may run and the authoritative column. 1. Original: v1 only; signal_db is authoritative. Adding the new column leads to 2. Expanded: v1 and v2; still signal_db. Retiring v1 and running a comparing backfill leads to 3. Reconciled: v2 and v3; still signal_db. Once the columns have zero mismatches, reads move: 4. Reads cut over: v2 and v3; signal_strength_db is authoritative, and both columns stay equal because every running version writes both. Retiring v2 leads to 5. Writes cut over: v3 and v4; signal_strength_db, and signal_db starts to go stale. Retiring v3 and dropping signal_db leads to 6. Contracted: v4 only. Rolling back from writes cut over first copies signal_strength_db back into signal_db. From contracted there is no rollback, only a restore from backup.",
      width: 840,
      height: 345,
      nodes: [
        { id: "original", label: "1. Original\nv1; truth: old column", kind: "state", x: 130, y: 80, width: 200 },
        { id: "expanded", label: "2. Expanded\nv1, v2; truth: old", kind: "state", x: 420, y: 80, width: 200 },
        { id: "reconciled", label: "3. Reconciled\nv2, v3; truth: old", kind: "state", x: 710, y: 80, width: 200 },
        { id: "reads", label: "4. Reads cut over\nv2, v3; truth: new", kind: "state", x: 710, y: 250, width: 200 },
        { id: "writes", label: "5. Writes cut over\nv3, v4; truth: new", kind: "state", x: 420, y: 250, width: 200 },
        { id: "contracted", label: "6. Contracted\nv4; old column dropped", kind: "outcome", x: 130, y: 250, width: 200 },
      ],
      edges: [
        { from: "original", to: "expanded", label: "Add column", kind: "normal", labelAt: [275, 50] },
        { from: "expanded", to: "reconciled", label: "v1 gone, backfill", kind: "normal", labelAt: [565, 50] },
        { from: "reconciled", to: "reads", label: "0 mismatches", kind: "normal", labelAt: [770, 165] },
        { from: "reads", to: "writes", label: "v2 gone", kind: "normal", labelAt: [565, 220] },
        { from: "writes", to: "contracted", label: "v3 gone, drop", kind: "normal", labelAt: [275, 220] },
        { from: "writes", to: "reads", label: "Rollback: copy new to old", kind: "retry", via: [[420, 310], [710, 310]], labelAt: [565, 330] },
      ],
    },
  },

  "fenced-write": {
    kind: "sequence",
    reviewedAgainst: [
      "stale-marshal: section 3, Fencing tokens (apply_write accepts incoming_token >= current_token)",
      "sim-stale-marshal: A takes token 7, pauses, B takes token 8 and commits, A resumes and is rejected",
    ],
    spec: {
      title: "The Stale Marshal: a fencing token stops a late write",
      description:
        "In order: 1. The lease service grants Worker A a lease with fencing token 7. 2. A pauses, and its lease expires while it is paused. 3. The lease service grants Worker B a new lease with token 8. 4. B writes to storage with token 8. 5. Storage accepts it; the highest token it has accepted is now 8. 6. A resumes, still believing it holds the lease. 7. A writes to storage with token 7. 8. Storage rejects the write, because 7 is older than 8. Without the token check, A's late write would overwrite B's.",
      participants: [
        { id: "a", label: "Worker A", kind: "worker" },
        { id: "lease", label: "Lease service", kind: "service" },
        { id: "b", label: "Worker B", kind: "worker" },
        { id: "storage", label: "Storage", kind: "database" },
      ],
      messages: [
        { from: "lease", to: "a", label: "Lease granted, token 7", kind: "normal" },
        { from: "a", to: "a", label: "Pauses; the lease expires", kind: "failure" },
        { from: "lease", to: "b", label: "New lease, token 8", kind: "normal" },
        { from: "b", to: "storage", label: "Write, token 8", kind: "normal" },
        { from: "storage", to: "b", label: "Accepted: highest token is 8", kind: "normal" },
        { from: "a", to: "a", label: "Resumes, still believes it holds the lease", kind: "failure" },
        { from: "a", to: "storage", label: "Late write, token 7", kind: "normal" },
        { from: "storage", to: "a", label: "Rejected: 7 is older than 8", kind: "failure" },
      ],
    },
  },

  "lock-per-process": {
    kind: "sequence",
    reviewedAgainst: [
      "last-item: section 7, asyncio.Lock protects nothing across processes; section 2, compare-and-swap",
      "sim-last-item: steps 2 (an asyncio.Lock per process) and 3 (let the database decide)",
    ],
    spec: {
      title: "The Last Item: two locks, one kit, and the database decides",
      description:
        "In order: 1. Process 1 acquires its own asyncio.Lock. 2. Process 2 acquires its own asyncio.Lock without waiting, because it is a different lock object. 3. Process 1 reads the stock: quantity 1. 4. Process 2 also reads quantity 1. 5. Process 1 writes quantity 0 and sells the kit. 6. Process 2 also writes quantity 0 and sells it again: two sales of one kit. The fix: 7. Process 1 sends one conditional UPDATE that subtracts 1 only where the quantity is above 0. 8. The database changes one row: sold. 9. Process 2 sends the same conditional UPDATE. 10. The database changes zero rows: sold out. The database checks and writes in one atomic step, so there is no gap between them.",
      participants: [
        { id: "p1", label: "Process 1", kind: "worker" },
        { id: "db", label: "Database", kind: "database" },
        { id: "p2", label: "Process 2", kind: "worker" },
      ],
      messages: [
        { from: "p1", to: "p1", label: "Acquires its own lock", kind: "normal" },
        { from: "p2", to: "p2", label: "Acquires a different lock: no wait", kind: "normal" },
        { from: "db", to: "p1", label: "Read: quantity 1", kind: "normal" },
        { from: "db", to: "p2", label: "Read: quantity 1", kind: "normal" },
        { from: "p1", to: "db", label: "Write quantity 0: sold", kind: "normal" },
        { from: "p2", to: "db", label: "Write quantity 0: sold again", kind: "failure" },
        { from: "p1", to: "db", label: "UPDATE quantity - 1 WHERE quantity > 0", kind: "normal" },
        { from: "db", to: "p1", label: "1 row: sold", kind: "normal" },
        { from: "p2", to: "db", label: "Same conditional UPDATE", kind: "normal" },
        { from: "db", to: "p2", label: "0 rows: sold out", kind: "normal" },
      ],
    },
  },

  "version-conflict": {
    kind: "sequence",
    reviewedAgainst: [
      "optimistic-concurrency (issue 338): section 2 (write only if nothing changed), section 3 (zero rows: refused, then classify), section 6 (409 with the current version) and section 7 (re-read and decide)",
      "sim-optimistic-concurrency, steps 2 and 5: write only if still at version 3; Clerk B re-reads version 4 and decides",
    ],
    spec: {
      title: "Optimistic concurrency: two writers, one version",
      description:
        "In order: 1. Writer A reads account 42 at version 3. 2. Writer B also reads it at version 3. 3. A sends UPDATE ... WHERE id = 42 AND version = 3. 4. The database updates one row, and the account is now at version 4. 5. B sends the same conditional UPDATE, still expecting version 3. 6. The database updates zero rows, because version 3 no longer exists. B gets a conflict (409 in the lab) instead of silently overwriting A. 7. B re-reads the account at version 4 and decides whether to retry.",
      participants: [
        { id: "a", label: "Writer A", kind: "client" },
        { id: "db", label: "Database", kind: "database" },
        { id: "b", label: "Writer B", kind: "client" },
      ],
      messages: [
        { from: "db", to: "a", label: "Read: account 42, version 3", kind: "normal" },
        { from: "db", to: "b", label: "Read: account 42, version 3", kind: "normal" },
        { from: "a", to: "db", label: "UPDATE ... WHERE version = 3", kind: "normal" },
        { from: "db", to: "a", label: "1 row: now version 4", kind: "normal" },
        { from: "b", to: "db", label: "UPDATE ... WHERE version = 3", kind: "normal" },
        { from: "db", to: "b", label: "0 rows: conflict (409)", kind: "failure" },
        { from: "b", to: "db", label: "Re-read version 4, then retry", kind: "retry" },
      ],
    },
  },

  "span-tree": {
    kind: "schematic",
    reviewedAgainst: [
      "distributed-tracing (issue 338): mission (POST /predict, 115 ms) and section 2 (a trace is a tree of spans sharing a trace ID; the gateway is the root, the propagation service and the database insert are its children, the Solar Data API call is the propagation service's child)",
      "sim-distributed-tracing, step 2: gateway 115 ms, propagation 85 ms, Solar Data API 60 ms, PostgreSQL 18 ms",
    ],
    spec: {
      title: "One trace, four spans",
      description:
        "Every span in the trace shares trace ID 4bf9…4736 and has its own span ID. The root span is the gateway's POST /predict, 115 ms, with no parent. Its two children are the propagation service's span, 85 ms, and the PostgreSQL insert, 18 ms; each records the gateway's span ID as its parent. The Solar Data API call, 60 ms, is a child of the propagation service's span and records that span's ID as its parent. A backend rebuilds this tree from the parent IDs, whatever order the spans arrive in.",
      width: 700,
      height: 400,
      nodes: [
        { id: "gateway", label: "Gateway: POST /predict\n115 ms, root (no parent)", kind: "service", x: 350, y: 60, width: 240 },
        { id: "propagation", label: "Propagation service\n85 ms", kind: "service", x: 190, y: 200, width: 200 },
        { id: "postgres", label: "PostgreSQL insert\n18 ms", kind: "database", x: 520, y: 200, width: 190 },
        { id: "solar", label: "Solar Data API call\n60 ms", kind: "service", x: 190, y: 340, width: 200 },
      ],
      edges: [
        { from: "gateway", to: "propagation", label: "parent of", kind: "normal", labelAt: [230, 125] },
        { from: "gateway", to: "postgres", label: "parent of", kind: "normal", labelAt: [480, 125] },
        { from: "propagation", to: "solar", label: "parent of", kind: "normal", labelAt: [250, 272] },
      ],
    },
  },

  "trace-waterfall": {
    kind: "timeline",
    reviewedAgainst: [
      "distributed-tracing (issue 338): section 3 and its code (gateway 0 to 115 ms, propagation 5 to 90, Solar Data API 20 to 80, PostgreSQL 92 to 110; exclusive times 12, 25, 60 and 18 ms)",
      "sim-distributed-tracing, step 2: the Solar Data API call accounts for most of the propagation service's time",
    ],
    spec: {
      title: "The waterfall for POST /predict",
      description:
        "The gateway's span runs from 0 to 115 ms. The propagation service's span starts at 5 ms and ends at 90 ms, 85 ms in all. Inside it, the Solar Data API call runs from 20 to 80 ms, 60 ms, so the propagation service itself accounts for only 25 ms. After the propagation service returns, the gateway's PostgreSQL insert runs from 92 to 110 ms, 18 ms. The gateway's own work, outside its two children, is 12 ms.",
      lanes: [
        { id: "gateway", label: "Gateway" },
        { id: "propagation", label: "Propagation" },
        { id: "solar", label: "Solar Data API" },
        { id: "postgres", label: "PostgreSQL" },
      ],
      moments: ["0–5 ms", "20 ms", "80–90 ms", "92–110 ms", "115 ms"],
      marks: [
        { lane: "gateway", at: 0, label: "Request\narrives at 0", kind: "event" },
        { lane: "propagation", at: 0, label: "Span starts\nat 5 ms", kind: "event" },
        { lane: "solar", at: 1, label: "Call\nsent", kind: "event" },
        { lane: "solar", at: 2, label: "Returns at 80:\n60 ms", kind: "event" },
        { lane: "propagation", at: 2, label: "Ends at 90: 85 ms,\n25 ms self", kind: "observation" },
        { lane: "postgres", at: 3, label: "Insert:\n18 ms", kind: "event" },
        { lane: "gateway", at: 4, label: "Responds: 115 ms,\n12 ms self", kind: "observation" },
      ],
    },
  },

  "taskgroup-failure": {
    kind: "sequence",
    reviewedAgainst: [
      "taskgroup (#289): sections 2 (when a child fails) and 3 (cooperative cancellation) and the fetch_telemetry finally example",
      "sim-taskgroup: A raises ConnectionError, the group cancels B, B runs finally, the group raises ExceptionGroup",
    ],
    spec: {
      title: "TaskGroup: one child fails, the sibling cleans up, then the group raises",
      description:
        "In order: 1. The TaskGroup starts Task A, fetch_forecast. 2. It starts Task B, fetch_telemetry, which begins awaiting readings. 3. Task A raises ConnectionError. 4. The group requests cancellation of Task B; the CancelledError is delivered at the await where B is suspended. 5. B's finally block runs, and its connection close completes. 6. B lets CancelledError propagate and finishes. 7. Only after every child has finished does the group raise ExceptionGroup containing the ConnectionError to the caller. Cleanup finishes before the group raises.",
      participants: [
        { id: "caller", label: "Caller", kind: "client" },
        { id: "group", label: "TaskGroup", kind: "service" },
        { id: "a", label: "Task A: forecast", kind: "worker" },
        { id: "b", label: "Task B: telemetry", kind: "worker" },
      ],
      messages: [
        { from: "group", to: "a", label: "create_task(fetch_forecast())", kind: "normal" },
        { from: "group", to: "b", label: "create_task(fetch_telemetry())", kind: "normal" },
        { from: "a", to: "group", label: "Raises ConnectionError", kind: "failure" },
        { from: "group", to: "b", label: "cancel(): delivered at B's await", kind: "failure" },
        { from: "b", to: "b", label: "finally: connection.close() completes", kind: "normal" },
        { from: "b", to: "group", label: "CancelledError propagates; done", kind: "normal" },
        { from: "group", to: "caller", label: "ExceptionGroup([ConnectionError])", kind: "failure" },
      ],
    },
  },

  "version-guard": {
    kind: "sequence",
    reviewedAgainst: [
      "out-of-order v2 (issue 330): the mission (A on the wire as v3, v1, v2), section 1 (replacement state needs only the newest version) and section 2 (the upsert's WHERE excluded.version > accounts.version)",
      "sim-out-of-order: steps 1 and 2",
    ],
    spec: {
      title: "Arrival order is not event order: naive and guarded consumers",
      description:
        "Account A's events arrive as version 3 (active), then version 1 (pending), then version 2 (approved). Naive consumer, in order: 1. It stores v3 active. 2. It overwrites with v1 pending. 3. It overwrites with v2 approved. 4. It ends at v2 approved: the newest event, v3, was lost and nothing raised an error. Guarded consumer, in order: 5. It stores v3 active. 6. It skips v1, because 1 is not newer than 3. 7. It skips v2, because 2 is not newer than 3. 8. It stays at v3 active. The check and the write are one conditional statement.",
      participants: [
        { id: "naive", label: "Naive consumer", kind: "worker" },
        { id: "broker", label: "Broker", kind: "queue" },
        { id: "guarded", label: "Guarded consumer", kind: "worker" },
      ],
      messages: [
        { from: "broker", to: "naive", label: "A v3 active: stored", kind: "normal" },
        { from: "broker", to: "naive", label: "A v1 pending: overwrites", kind: "failure" },
        { from: "broker", to: "naive", label: "A v2 approved: overwrites", kind: "failure" },
        { from: "naive", to: "naive", label: "Ends at v2 approved: v3 lost", kind: "failure" },
        { from: "broker", to: "guarded", label: "A v3 active: stored", kind: "normal" },
        { from: "broker", to: "guarded", label: "A v1 pending: 1 is not newer than 3, skipped", kind: "inactive" },
        { from: "broker", to: "guarded", label: "A v2 approved: 2 is not newer than 3, skipped", kind: "inactive" },
        { from: "guarded", to: "guarded", label: "Stays at v3 active", kind: "normal" },
      ],
    },
  },

  "reorder-buffer": {
    kind: "sequence",
    reviewedAgainst: [
      "missing-dispatch (issue 330): section 2 and test_ex1_broken_heap.py (a late copy of 1 stays at heap[0]) and section 3 (classify before storing)",
      "sim-missing-dispatch: steps 1 and 2",
    ],
    spec: {
      title: "A late copy: the naive heap stops, the guarded buffer drops it",
      description:
        "Both buffers receive ledger entries 1, then a redelivered copy of 1, then 3, then 2. Naive heap, in order: 1. Entry 1 is released. 2. The copy of 1 is pushed and sits at the top of the heap, smaller than everything. 3. Entry 3 is pushed behind it. 4. Entry 2 arrives, but the top is the stale 1, not 2, so nothing is released, now or ever. Guarded buffer, in order: 5. Entry 1 is released. 6. The copy of 1 is below the next expected number, so it is dropped. 7. Entry 3 is buffered behind the gap at 2. 8. Entry 2 arrives and releases 2 and 3.",
      participants: [
        { id: "heap", label: "Naive heap", kind: "worker" },
        { id: "broker", label: "Broker", kind: "queue" },
        { id: "guarded", label: "Guarded buffer", kind: "worker" },
      ],
      messages: [
        { from: "broker", to: "heap", label: "1: released", kind: "normal" },
        { from: "broker", to: "heap", label: "1 again: pushed, stuck at the top", kind: "failure" },
        { from: "broker", to: "heap", label: "3: pushed behind it", kind: "inactive" },
        { from: "broker", to: "heap", label: "2: top is 1, nothing released", kind: "failure" },
        { from: "broker", to: "guarded", label: "1: released", kind: "normal" },
        { from: "broker", to: "guarded", label: "1 again: already released, dropped", kind: "inactive" },
        { from: "broker", to: "guarded", label: "3: buffered behind 2", kind: "normal" },
        { from: "broker", to: "guarded", label: "2: releases 2 and 3", kind: "normal" },
      ],
    },
  },

  "shared-cached-value": {
    kind: "sequence",
    reviewedAgainst: [
      "yesterdays-orders (issue 330): the mission and section 2 (test_ex2_mutation.py: a caller's change lands in the cached dict; a frozen Policy refuses it)",
      "sim-yesterdays-orders: steps 1 and 2",
    ],
    spec: {
      title: "One cached object, every caller: a dict versus a frozen value",
      description:
        "With a cached dict, in order: 1. Request A asks for policy version 3; the cache misses, loads it and stores the dict. 2. The cache returns that same dict to A. 3. A sets max_retries to 0 for its own call, changing the cached dict. 4. Request B asks for version 3 and gets a hit: the same dict, now with max_retries 0. With a frozen value: 5. The cache returns a frozen Policy to A. 6. A's assignment raises FrozenInstanceError. 7. Request B asks for version 3. 8. B gets max_retries 3, unchanged.",
      participants: [
        { id: "a", label: "Request A", kind: "client" },
        { id: "cache", label: "lru_cache", kind: "service" },
        { id: "b", label: "Request B", kind: "client" },
      ],
      messages: [
        { from: "a", to: "cache", label: "policy(3): miss, loads a dict", kind: "normal" },
        { from: "cache", to: "a", label: "returns the cached dict itself", kind: "normal" },
        { from: "a", to: "a", label: "max_retries = 0: changes the cache", kind: "failure" },
        { from: "cache", to: "b", label: "hit: same dict, max_retries 0", kind: "failure" },
        { from: "cache", to: "a", label: "returns a frozen Policy", kind: "normal" },
        { from: "a", to: "a", label: "assignment raises FrozenInstanceError", kind: "inactive" },
        { from: "b", to: "cache", label: "policy(3): hit", kind: "normal" },
        { from: "cache", to: "b", label: "max_retries 3, unchanged", kind: "normal" },
      ],
    },
  },

  "saga-uncertain": {
    kind: "sequence",
    reviewedAgainst: [
      "sagas-and-clock-skew v2 (issue 337): section 3 (definite failure or uncertain outcome) and the warning callout; tests_order_saga.py os_uncertain_is_not_failure",
      "sim-sagas-and-clock-skew: step lost-reply",
    ],
    spec: {
      title: "A lost reply is uncertain, not failed",
      description:
        "The orchestrator and Payments, in order: 1. The orchestrator sends charge with operation ID 7732:charge. 2. Payments applies the charge, but the reply is lost and the orchestrator sees a timeout. 3. The orchestrator does not refund: it records the step as uncertain. 4. It retries the charge with the same operation ID. 5. Payments recognizes the ID and returns the original success without charging again. 6. The orchestrator records the step and moves on to shipping.",
      participants: [
        { id: "orchestrator", label: "Orchestrator", kind: "worker" },
        { id: "payments", label: "Payments", kind: "service" },
      ],
      messages: [
        { from: "orchestrator", to: "payments", label: "charge 7732:charge", kind: "normal" },
        { from: "payments", to: "orchestrator", label: "applied, reply lost", kind: "failure" },
        { from: "orchestrator", to: "orchestrator", label: "uncertain: no refund", kind: "inactive" },
        { from: "orchestrator", to: "payments", label: "retry 7732:charge", kind: "normal" },
        { from: "payments", to: "orchestrator", label: "same ID: original success", kind: "normal" },
        { from: "orchestrator", to: "orchestrator", label: "record: charged; continue", kind: "normal" },
      ],
    },
  },
  "lamport-messages": {
    kind: "sequence",
    reviewedAgainst: [
      "clocks-disagree (issue 337): section 3 (Lamport clocks), lamport.py and test_ex2_lamport.py",
      "sim-clocks-disagree: steps wall and lamport",
    ],
    spec: {
      title: "A message orders send before receive, whatever the wall clocks say",
      description:
        "Server A runs half a second fast and server B half a second slow. In order: 1. A has two local events, Lamport times 1 and 2. 2. B has one local event, time 1. 3. A sends a request at time 3, logged at wall time 10:00:00.500. 4. B receives it and sets max(1, 3) plus 1, time 4. 5. B replies at time 5, logged at wall time 09:59:59.520, earlier than the request on the wall clock. 6. A receives the reply and sets max(3, 5) plus 1, time 6. Lamport times follow the message chain; wall times reverse it.",
      participants: [
        { id: "a", label: "Server A (fast)", kind: "service" },
        { id: "b", label: "Server B (slow)", kind: "service" },
      ],
      messages: [
        { from: "a", to: "a", label: "local events: 1, 2", kind: "inactive" },
        { from: "b", to: "b", label: "local event: 1", kind: "inactive" },
        { from: "a", to: "b", label: "send at 3 (wall 10:00:00.500)", kind: "normal" },
        { from: "b", to: "b", label: "receive: max(1, 3) + 1 = 4", kind: "normal" },
        { from: "b", to: "a", label: "reply at 5 (wall 09:59:59.520)", kind: "failure" },
        { from: "a", to: "a", label: "receive: max(3, 5) + 1 = 6", kind: "normal" },
      ],
    },
  },
  "model-lockstep": {
    kind: "sequence",
    reviewedAgainst: [
      "find-the-counterexample (issue 337): section 3 (transition properties and a reference model), test_ex2_behaviour.py and proptest.py first_mismatch",
      "sim-find-the-counterexample: step model",
    ],
    spec: {
      title: "A reference model runs in lockstep and catches a wrong refill",
      description:
        "A test runner applies the same generated operations to the token bucket and to a simple reference model, both with capacity 3 and one token a second, and compares the answer and the tokens after each one. In order: 1. Take: both grant, both have 2 tokens. 2. Take: both grant, both have 1 token. 3. Advance one second: the model has 2 tokens, but the broken bucket refilled to 3. 4. The runner reports a mismatch at the third operation.",
      participants: [
        { id: "bucket", label: "Token bucket", kind: "service" },
        { id: "runner", label: "Test runner", kind: "client" },
        { id: "model", label: "Reference model", kind: "worker" },
      ],
      messages: [
        { from: "runner", to: "bucket", label: "take: granted, 2 left", kind: "normal" },
        { from: "runner", to: "model", label: "take: granted, 2 left", kind: "normal" },
        { from: "runner", to: "bucket", label: "take: granted, 1 left", kind: "normal" },
        { from: "runner", to: "model", label: "take: granted, 1 left", kind: "normal" },
        { from: "runner", to: "bucket", label: "advance 1 s: 3 tokens", kind: "failure" },
        { from: "runner", to: "model", label: "advance 1 s: 2 tokens", kind: "normal" },
        { from: "runner", to: "runner", label: "mismatch at operation 3", kind: "failure" },
      ],
    },
  },
  "paramspec-flow": {
    kind: "sequence",
    reviewedAgainst: [
      "preserve-the-contract (issue 337): sections 1 and 2, paramspec_lost.py and paramspec_kept.py, checked by services/runner/tests/test_typing_examples.py",
      "sim-preserve-the-contract: steps untyped and paramspec",
    ],
    spec: {
      title: "What the type checker sees through a decorator",
      description:
        "A call site calls calculate_total(9.99, '3') through a logging decorator. With the decorator typed Callable[..., Any]: 1. The type checker asks the decorated function's type. 2. It gets any arguments, returning Any. 3. The bad call passes, and fails only at runtime. With the decorator typed Callable[P, R]: 4. The type checker asks again. 5. It gets price: float, quantity: int, returning float. 6. It reports the bad call: argument 2 is a str, expected int.",
      participants: [
        { id: "caller", label: "Call site", kind: "client" },
        { id: "checker", label: "Type checker", kind: "worker" },
        { id: "decorated", label: "Decorated function", kind: "service" },
      ],
      messages: [
        { from: "checker", to: "decorated", label: "Callable[..., Any]: your type?", kind: "normal" },
        { from: "decorated", to: "checker", label: "any arguments, returns Any", kind: "inactive" },
        { from: "checker", to: "caller", label: "calculate_total(9.99, '3'): no error", kind: "failure" },
        { from: "checker", to: "decorated", label: "Callable[P, R]: your type?", kind: "normal" },
        { from: "decorated", to: "checker", label: "(price: float, quantity: int) -> float", kind: "normal" },
        { from: "checker", to: "caller", label: "argument 2: str, expected int", kind: "normal" },
      ],
    },
  },
  "boundary-validation": {
    kind: "sequence",
    reviewedAgainst: [
      "dispatch-manifest (issue 337): section 2 (erased at runtime), boundary.py and test_ex1_runtime.py",
      "sim-dispatch-manifest: steps erased and validate",
    ],
    spec: {
      title: "Validate where JSON enters; the TypedDict describes what's been checked",
      description:
        "A provider sends observations as JSON to a boundary validator, which passes only checked observations to the report. In order: 1. An observation without signal_db arrives: it is valid, and passed on with signal_db left absent. 2. An observation with frequency_khz as a string arrives: it is rejected with the field named. 3. An observation with signal_db set to null arrives: it is rejected, because the key may be absent but not null. 4. The report reads signal_db with .get() and a default.",
      participants: [
        { id: "provider", label: "Provider", kind: "service" },
        { id: "validator", label: "Boundary validator", kind: "worker" },
        { id: "report", label: "Report", kind: "client" },
      ],
      messages: [
        { from: "provider", to: "validator", label: "no signal_db: valid", kind: "normal" },
        { from: "validator", to: "report", label: "Observation, signal_db absent", kind: "normal" },
        { from: "provider", to: "validator", label: "frequency_khz \"7074\": rejected", kind: "failure" },
        { from: "provider", to: "validator", label: "signal_db null: rejected", kind: "failure" },
        { from: "report", to: "report", label: "obs.get(\"signal_db\", default)", kind: "normal" },
      ],
    },
  },
  "lag-reorder": {
    kind: "timeline",
    reviewedAgainst: [
      "late-dispatch (issue 334): section 1 (a lag model you can drive; apply strictly in LSN order), sim.py and test_ex1_four_kinds_of_lag.py test_out_of_order_delivery_overwrites_a_newer_value (delays 0, 90 and 30 ms)",
      "sim-late-dispatch: step order",
    ],
    spec: {
      title: "A correction overtakes its revision",
      description:
        "The primary commits three values for obs-17 at time 0: kp 4.3 (LSN 1), kp 5.0 (LSN 2) and the correction kp 5.2 (LSN 3). LSN 1 arrives at once, LSN 3 after 30 ms and LSN 2 after 90 ms. The careful replica applies strictly in LSN order: at 30 ms it holds LSN 3 back, at 50 ms a read gets the stale kp 4.3, and at 90 ms it applies LSN 2 and then LSN 3, ending on kp 5.2. The careless replica applies whatever arrives: it shows kp 5.2 at 30 ms, then lets the late LSN 2 overwrite it at 90 ms, and stays on kp 5.0 for good.",
      lanes: [
        { id: "primary", label: "Primary" },
        { id: "careful", label: "Careful replica" },
        { id: "naive", label: "Careless replica" },
      ],
      moments: ["0 ms", "30 ms", "50 ms", "90 ms"],
      marks: [
        { lane: "primary", at: 0, label: "Commits LSN 1, 2, 3:\n4.3, 5.0, 5.2", kind: "event" },
        { lane: "careful", at: 0, label: "Applies LSN 1:\nkp 4.3", kind: "event" },
        { lane: "naive", at: 0, label: "Applies LSN 1:\nkp 4.3", kind: "event" },
        { lane: "careful", at: 1, label: "LSN 3 arrives:\nheld back", kind: "event" },
        { lane: "naive", at: 1, label: "LSN 3 arrives:\nshows kp 5.2", kind: "event" },
        { lane: "careful", at: 2, label: "Read: kp 4.3\n(stale)", kind: "observation" },
        { lane: "naive", at: 2, label: "Read: kp 5.2", kind: "observation" },
        { lane: "careful", at: 3, label: "LSN 2 arrives:\napplies 2, 3: kp 5.2", kind: "event" },
        { lane: "naive", at: 3, label: "LSN 2 arrives:\nkp 5.0, wrong for good", kind: "event" },
      ],
    },
  },
  "history-inversion": {
    kind: "timeline",
    reviewedAgainst: [
      "one-truth-many-copies (issue 334): section 1 (intervals, precedence, linearization points) and test_ex1_histories.py test_new_old_inversion_is_not_linearizable (write 0 to 10, reads 1 to 2 and 3 to 4)",
      "sim-one-truth-many-copies: step inversion",
    ],
    spec: {
      title: "A new-old inversion: each read is legal alone, not together",
      description:
        "The register starts at 10. Client A writes 20 from t = 0 to t = 10. Client B reads from t = 1 to t = 2 and gets 20, so the write must take effect before t = 2. Client C reads from t = 3 to t = 4, after B has finished, and gets 10, so the write must take effect after t = 3. No single instant satisfies both, so the history is not linearizable, although B's read with the write, or C's read with the write, would each be legal on its own.",
      lanes: [
        { id: "a", label: "A: write(20)" },
        { id: "b", label: "B: read" },
        { id: "c", label: "C: read" },
      ],
      moments: ["t = 0", "t = 1 to 2", "t = 3 to 4", "t = 10"],
      marks: [
        { lane: "a", at: 0, label: "Invokes write(20)", kind: "event" },
        { lane: "b", at: 1, label: "Reads from 1 to 2:\nreturns 20", kind: "event" },
        { lane: "a", at: 1, label: "So the write takes\neffect before t = 2", kind: "observation" },
        { lane: "c", at: 2, label: "Reads from 3 to 4:\nreturns 10", kind: "event" },
        { lane: "a", at: 2, label: "...and after t = 3:\nimpossible", kind: "observation" },
        { lane: "a", at: 3, label: "Write responds", kind: "event" },
      ],
    },
  },
  "condition-recheck": {
    kind: "sequence",
    reviewedAgainst: [
      "wait-for-the-signal (issue 334): section 1 (wait releases the lock, sleeps, reacquires; a wakeup means only that the state may have changed) and health.py",
      "sim-wait-for-the-signal: steps spurious and quorum",
    ],
    spec: {
      title: "A wakeup is a reason to look again",
      description:
        "A waiter needs two healthy replicas; a reporter updates the health board. In order: 1. The waiter checks under the lock: no replica is healthy, so it calls wait(), which releases the lock. 2. The reporter marks r1 healthy and calls notify_all. 3. The waiter wakes and reacquires the lock. 4. It checks again: one healthy replica is fewer than two, so it waits again. 5. The reporter marks r2 healthy and notifies. 6. The waiter wakes, checks, finds two, and returns a snapshot of the healthy set.",
      participants: [
        { id: "waiter", label: "Waiter", kind: "worker" },
        { id: "board", label: "Health board", kind: "state" },
        { id: "reporter", label: "Reporter", kind: "service" },
      ],
      messages: [
        { from: "waiter", to: "board", label: "check: 0 < 2, wait()", kind: "inactive" },
        { from: "reporter", to: "board", label: "r1 healthy; notify_all", kind: "normal" },
        { from: "board", to: "waiter", label: "wake; reacquire lock", kind: "normal" },
        { from: "waiter", to: "board", label: "check: 1 < 2, wait again", kind: "inactive" },
        { from: "reporter", to: "board", label: "r2 healthy; notify_all", kind: "normal" },
        { from: "board", to: "waiter", label: "check: 2 >= 2, snapshot", kind: "normal" },
      ],
    },
  },
  "weak-registry": {
    kind: "sequence",
    reviewedAgainst: [
      "ghosts-in-the-registry (issue 334): sections 1 to 3 (owners first; weak references; reclamation is not cleanup), test_ex1_ownership.py and test_ex3_cleanup.py",
      "sim-ghosts-in-the-registry: steps weak, not-closed and explicit",
    ],
    spec: {
      title: "The owner closes; the weak registry only forgets",
      description:
        "A request owns a connection; a weak-value registry indexes it by name. In order: 1. The request opens the connection and holds the only strong reference. 2. It registers the connection; the registry holds a weak reference, which keeps nothing alive. 3. While the request holds it, the registry finds it by name. 4. The request closes the connection explicitly when its work is done. 5. It drops its last reference. 6. Once the connection is collected, the registry's entry vanishes. Forgetting never closed anything: step 4 did.",
      participants: [
        { id: "request", label: "Request (owner)", kind: "client" },
        { id: "connection", label: "Connection", kind: "service" },
        { id: "registry", label: "Weak registry", kind: "state" },
      ],
      messages: [
        { from: "request", to: "connection", label: "open: strong reference", kind: "normal" },
        { from: "request", to: "registry", label: "register: weak reference", kind: "normal" },
        { from: "registry", to: "connection", label: "found by name while owned", kind: "normal" },
        { from: "request", to: "connection", label: "close() explicitly", kind: "normal" },
        { from: "request", to: "request", label: "drop the last reference", kind: "normal" },
        { from: "registry", to: "registry", label: "entry vanishes on collection", kind: "inactive" },
      ],
    },
  },
  "contract-suite": {
    kind: "sequence",
    reviewedAgainst: [
      "one-contract (issue 334): sections 2 and 3 (one parametrized suite; catching the fake), conftest.py and test_contract.py: 20 runs per implementation, 58 of 60 pass with the tidy fake, failing for '' and '  padded  '",
      "sim-one-contract: step contract",
    ],
    spec: {
      title: "One contract suite, three implementations",
      description:
        "A parametrized fixture runs the same 20 contract runs against each repository. In order: 1. MemoryRepository passes all 20. 2. SqliteRepository passes all 20. 3. TidyMemoryRepository, the fake that trims values and treats empty as missing, fails 2: the empty string comes back as None and the padded string comes back trimmed. The contract decides that the fake is wrong.",
      participants: [
        { id: "suite", label: "Contract suite", kind: "worker" },
        { id: "memory", label: "Memory", kind: "database" },
        { id: "sqlite", label: "SQLite", kind: "database" },
        { id: "tidy", label: "Tidy fake", kind: "database" },
      ],
      messages: [
        { from: "suite", to: "memory", label: "20 runs: pass", kind: "normal" },
        { from: "suite", to: "sqlite", label: "20 runs: pass", kind: "normal" },
        { from: "suite", to: "tidy", label: "20 runs: 2 fail", kind: "failure" },
        { from: "tidy", to: "suite", label: "'' became None", kind: "failure" },
        { from: "tidy", to: "suite", label: "padded value trimmed", kind: "failure" },
      ],
    },
  },
  "digest-exchange": {
    kind: "sequence",
    reviewedAgainst: [
      "missing-dispatches (issue 324): sections 1 and 2 (bucket digests over a canonical encoding; only mismatched buckets are compared; newest version wins and each copy counts), repair.py and test_ex1_digests.py",
      "sim-missing-dispatches: steps outage and anti-entropy",
    ],
    spec: {
      title: "Sixteen digests, then only the buckets that differ",
      description:
        "Replicas A and B each hold 1,000 observations; B missed two updates while offline. In order: 1. A sends B its 16 bucket digests. 2. B compares them with its own: buckets 11 and 12 differ, the other 14 match. 3. B sends the keys and versions in those two buckets. 4. A finds observation_42 newer on A (version 5 against 3) and observation_1001 missing on B. 5. A sends both records, and B stores them: 2 copies. 6. A second pass finds all 16 digests equal and copies nothing.",
      participants: [
        { id: "a", label: "Replica A", kind: "database" },
        { id: "b", label: "Replica B (was offline)", kind: "database" },
      ],
      messages: [
        { from: "a", to: "b", label: "16 bucket digests", kind: "normal" },
        { from: "b", to: "b", label: "buckets 11, 12 differ", kind: "failure" },
        { from: "b", to: "a", label: "keys and versions in 11, 12", kind: "normal" },
        { from: "a", to: "a", label: "obs_42 newer; obs_1001 missing", kind: "normal" },
        { from: "a", to: "b", label: "2 records: 2 copies", kind: "retry" },
        { from: "a", to: "b", label: "second pass: digests equal", kind: "inactive" },
      ],
    },
  },
  "completeness-report": {
    kind: "sequence",
    reviewedAgainst: [
      "incomplete-signal (issue 324): sections 1 and 3 (expected sources from the contract; every missing source has a reason; freshness judged on arrival), forecast.py and test_ex2_contract.py",
      "sim-incomplete-signal: steps partial, unconfigured and stale",
    ],
    spec: {
      title: "Every expected source is present or missing with a reason",
      description:
        "The forecast's contract expects solar, geomagnetic and propagation. In order: 1. The forecast calls the solar provider, which answers with a fresh reading. 2. It calls the geomagnetic provider, which doesn't answer within 50 ms: missing, timeout. 3. The propagation provider isn't configured, so it isn't called: missing, not-configured. 4. The forecast returns data for solar, missing entries for the other two, and complete set to false.",
      participants: [
        { id: "forecast", label: "Forecast", kind: "service" },
        { id: "solar", label: "Solar", kind: "service" },
        { id: "geo", label: "Geomagnetic", kind: "service" },
      ],
      messages: [
        { from: "forecast", to: "solar", label: "fetch", kind: "normal" },
        { from: "solar", to: "forecast", label: "reading, 5 s old: data", kind: "normal" },
        { from: "forecast", to: "geo", label: "fetch, 50 ms timeout", kind: "normal" },
        { from: "geo", to: "forecast", label: "no answer: timeout", kind: "failure" },
        { from: "forecast", to: "forecast", label: "propagation: not-configured", kind: "inactive" },
        { from: "forecast", to: "forecast", label: "complete = false", kind: "normal" },
      ],
    },
  },
  "exit-stack-unwind": {
    kind: "sequence",
    reviewedAgainst: [
      "close-every-gate (issue 324): section 1 (only successfully entered resources are pushed; exits run newest first; a callback registered first runs last), gates.py and test_ex1_cleanup.py",
      "sim-close-every-gate: step refused",
    ],
    spec: {
      title: "db3 refuses: the stack closes db2, then db1",
      description:
        "A repair job enters three shard connections on one AsyncExitStack, with a metrics flush registered first. In order: 1. db1 opens. 2. db2 opens. 3. db3 raises ConnectionError while opening, so it is never pushed onto the stack. 4. The stack unwinds newest first: db2 closes. 5. db1 closes. 6. The metrics flush runs last, and the ConnectionError reaches the caller. db3 is never closed, because it never opened.",
      participants: [
        { id: "job", label: "Repair job", kind: "worker" },
        { id: "db1", label: "db1", kind: "database" },
        { id: "db2", label: "db2", kind: "database" },
        { id: "db3", label: "db3", kind: "database" },
      ],
      messages: [
        { from: "job", to: "db1", label: "open", kind: "normal" },
        { from: "job", to: "db2", label: "open", kind: "normal" },
        { from: "db3", to: "job", label: "refused: not pushed", kind: "failure" },
        { from: "job", to: "db2", label: "close (newest first)", kind: "retry" },
        { from: "job", to: "db1", label: "close", kind: "retry" },
        { from: "job", to: "job", label: "flush metrics, then raise", kind: "normal" },
      ],
    },
  },
  "stale-cached-value": {
    kind: "timeline",
    reviewedAgainst: [
      "yesterdays-coordinates (issue 324): sections 1 and 2 (the value is stored in __dict__; nothing checks inputs; invalidate by popping the name), path.py and test_ex2_invalidation.py",
      "sim-yesterdays-coordinates: steps cached and stale",
    ],
    spec: {
      title: "A cached distance outlives its waypoints",
      description:
        "A route's inputs and its cached distance, in four moments. 1. The desk reads distance_km: the method runs and stores the two-stop distance in the instance __dict__. 2. Gallup is added to the waypoints without invalidating: the inputs now have three stops. 3. The desk reads distance_km again and gets the two-stop value: stale. 4. The change goes through a method that pops distance_km from __dict__, and the next read recomputes the three-stop distance.",
      lanes: [
        { id: "inputs", label: "Waypoints" },
        { id: "cache", label: "Cached distance" },
      ],
      moments: ["First read", "Add a stop", "Read again", "Invalidate"],
      marks: [
        { lane: "inputs", at: 0, label: "2 stops", kind: "event" },
        { lane: "cache", at: 0, label: "Computed, stored\nin __dict__", kind: "event" },
        { lane: "inputs", at: 1, label: "3 stops, no\ninvalidation", kind: "event" },
        { lane: "cache", at: 2, label: "Still the 2-stop\nvalue: stale", kind: "observation" },
        { lane: "cache", at: 3, label: "Popped, then\nrecomputed: 3 stops", kind: "event" },
      ],
    },
  },
  "recovery-cycle": {
    kind: "timeline",
    reviewedAgainst: [
      "data-distribution-and-repair v2 (issue 324): section 2 (the recovery contract: refused writes apply nothing, recovery repairs nothing alone, repair counts stale and missing copies, convergence needs every replica up)",
      "sim-data-distribution-and-repair-01 v2: steps outage, refused and recover",
    ],
    spec: {
      title: "An outage, a refused write, and a counted repair",
      description:
        "Three replicas with W = 2, in four moments. 1. Replica c goes down; a and b accept a revision of obs-17, a new obs-19 and a tombstone for obs-7. 2. b also goes down; a write is refused because only one replica is up, and nothing is applied. 3. b and c come back; c still holds the old obs-17 and obs-7 and no obs-19, because recovery alone repairs nothing. 4. Anti-entropy writes 3 copies to c, 2 stale and 1 missing, and the cluster has converged.",
      lanes: [
        { id: "a", label: "Replica a" },
        { id: "b", label: "Replica b" },
        { id: "c", label: "Replica c" },
      ],
      moments: ["c down", "b down too", "Both recover", "Anti-entropy"],
      marks: [
        { lane: "a", at: 0, label: "Accepts 3 writes", kind: "event" },
        { lane: "c", at: 0, label: "Down: applies\nnothing", kind: "event" },
        { lane: "a", at: 1, label: "Write refused:\n1 of 2 up", kind: "observation" },
        { lane: "c", at: 2, label: "Back, still\nstale", kind: "observation" },
        { lane: "c", at: 3, label: "2 stale, 1 missing\nrepaired", kind: "event" },
        { lane: "b", at: 3, label: "Converged", kind: "observation" },
      ],
    },
  },
  "saga-compensation": {
    kind: "schematic",
    reviewedAgainst: [
      "sagas-and-clock-skew v2 (issue 337): sections 1 and 2 (no rollback across services; compensation is not rollback; stable operation IDs) and test_ex1_compensation.py",
      "sim-sagas-and-clock-skew: steps forward and declined",
    ],
    spec: {
      title: "A saga: forward steps, and compensations in reverse",
      description:
        "Forward, left to right: reserve inventory, then charge payment, then schedule shipment, and the order is complete. Each step is its own local transaction. If reserving fails, there is nothing to undo and the saga ends compensated. If charging fails, the saga releases the reservation. If shipping fails, the saga refunds the payment, then releases the reservation: compensations run in reverse order, right to left. Each compensation is idempotent, so a redelivered failure event does not refund twice.",
      width: 860,
      height: 300,
      nodes: [
        { id: "reserve", label: "Reserve inventory", kind: "state", x: 110, y: 70, width: 160 },
        { id: "charge", label: "Charge payment", kind: "state", x: 330, y: 70, width: 160 },
        { id: "ship", label: "Schedule shipment", kind: "state", x: 550, y: 70, width: 160 },
        { id: "complete", label: "Order complete", kind: "outcome", x: 765, y: 70, width: 150 },
        { id: "compensated", label: "Saga ends\ncompensated", kind: "outcome", x: 110, y: 240, width: 160 },
        { id: "release", label: "Release reservation\nidempotent", kind: "state", x: 330, y: 240, width: 160 },
        { id: "refund", label: "Refund payment\nidempotent", kind: "state", x: 550, y: 240, width: 160 },
      ],
      edges: [
        { from: "reserve", to: "charge", label: "Reserved", kind: "normal", labelAt: [220, 40] },
        { from: "charge", to: "ship", label: "Charged", kind: "normal", labelAt: [440, 40] },
        { from: "ship", to: "complete", label: "Scheduled", kind: "normal", labelAt: [658, 40] },
        { from: "reserve", to: "compensated", label: "Reserve fails", kind: "failure", labelAt: [162, 155] },
        { from: "charge", to: "release", label: "Charge fails", kind: "failure", labelAt: [380, 155] },
        { from: "ship", to: "refund", label: "Shipping fails", kind: "failure", labelAt: [604, 155] },
        { from: "refund", to: "release", label: "Then", kind: "normal", labelAt: [440, 210] },
        { from: "release", to: "compensated", label: "Then", kind: "normal", labelAt: [220, 210] },
      ],
    },
  },

  "expand-contract": {
    kind: "schematic",
    reviewedAgainst: [
      "two-version-frontier: section 1, expand and contract (app_v1/v2/v3 and test_contracting_too_early_breaks_the_old_version), and the interview answer",
      "sim-two-version-frontier: steps 1 (rename in one step), 2 (expand, then dual-write) and 5 (backfill, switch, contract)",
    ],
    spec: {
      title: "Expand and contract: renaming name to display_name",
      description:
        "Five phases, in order across the top row and then back along the bottom row, with the app versions that may run in each. 1. Expand: add the display_name column; only v1 runs, and it ignores the new column. Deploy v2. 2. Write both, read either: v1 and v2 run side by side; v2 writes both columns and reads display_name, falling back to name. Retire v1. 3. Backfill: copy name into display_name for old rows; only v2 runs, so no new row is missing display_name. Deploy v3. 4. Read the new column only: v2 and v3 run; v3 reads only display_name. Retire v2. 5. Contract: drop the name column; only v3 runs. The failure path: dropping name while v1 is still deployed breaks it with 'no such column: name'.",
      width: 760,
      height: 290,
      nodes: [
        { id: "expand", label: "1. Add display_name\nruns: v1", kind: "state", x: 130, y: 80, width: 190 },
        { id: "dual", label: "2. Write both, read either\nruns: v1 + v2", kind: "state", x: 380, y: 80, width: 190 },
        { id: "backfill", label: "3. Backfill old rows\nruns: v2", kind: "state", x: 630, y: 80, width: 190 },
        { id: "switch", label: "4. Read display_name only\nruns: v2 + v3", kind: "state", x: 630, y: 230, width: 190 },
        { id: "contract", label: "5. Drop name\nruns: v3", kind: "outcome", x: 380, y: 230, width: 190 },
      ],
      edges: [
        { from: "expand", to: "dual", label: "Deploy v2", kind: "normal", labelAt: [255, 60] },
        { from: "dual", to: "backfill", label: "Retire v1", kind: "normal", labelAt: [505, 60] },
        { from: "backfill", to: "switch", label: "Deploy v3", kind: "normal", labelAt: [680, 160] },
        { from: "switch", to: "contract", label: "Retire v2", kind: "normal", labelAt: [505, 212] },
        {
          from: "expand",
          to: "contract",
          label: "Drop name too early: v1 fails, no such column: name",
          kind: "failure",
          via: [[130, 230]],
          labelAt: [302, 170],
        },
      ],
    },
  },

  "deadline-budget": {
    kind: "timeline",
    reviewedAgainst: [
      "request-deadlines (issue 325): the mission (Weather 900 ms, Rail 950 ms, Stage 980 ms, reply at 2,830 ms after the client gave up at 2,000 ms) and section 1 (timeouts vs deadlines; each call gets the smaller of its timeout and the time left)",
      "sim-request-deadlines, steps 1 and 2 (kept from the original The 2-Second Request): with a shared deadline Stage gets the 150 ms left, then 504 and no retry",
    ],
    spec: {
      title: "One 2,000 ms budget across three calls",
      description:
        "GET /itinerary has a 2,000 ms deadline and calls Weather, Rail and Stage in turn, each with a 1,000 ms timeout. Weather takes 900 ms and Rail 950 ms. With per-call timeouts only, nothing times out: Stage starts at 1,850 ms and takes 980 ms, so the response is sent at 2,830 ms. The client gave up at 2,000 ms, so nobody receives it. With one shared deadline, the handler knows 1,100 ms is left after Weather and 150 ms after Rail. Stage gets only those 150 ms and is cancelled at 2,000 ms; the handler returns 504 Gateway Timeout and starts no retry, because the budget is spent.",
      lanes: [
        { id: "client", label: "Client" },
        { id: "per-call", label: "Per-call timeouts" },
        { id: "shared", label: "Shared deadline" },
      ],
      moments: ["0 ms", "900 ms", "1,850 ms", "2,000 ms", "2,830 ms"],
      marks: [
        { lane: "client", at: 0, label: "Sends request,\ndeadline 2,000 ms", kind: "event" },
        { lane: "per-call", at: 1, label: "Weather done", kind: "event" },
        { lane: "shared", at: 1, label: "Weather done:\n1,100 ms left", kind: "observation" },
        { lane: "per-call", at: 2, label: "Rail done;\nStage starts", kind: "event" },
        { lane: "shared", at: 2, label: "Rail done:\n150 ms left", kind: "observation" },
        { lane: "client", at: 3, label: "Gives up", kind: "event" },
        { lane: "per-call", at: 3, label: "Still waiting on\nStage: no timeout", kind: "observation" },
        { lane: "shared", at: 3, label: "Stage cancelled;\n504, no retry", kind: "event" },
        { lane: "per-call", at: 4, label: "Responds;\nnobody is waiting", kind: "event" },
      ],
    },
  },

  "quorum-overlap": {
    kind: "schematic",
    reviewedAgainst: [
      "replication-and-quorums v2 (issue 334): section 1 (with R + W > N every read group shares a replica with every write group, by counting; the lesson's own example is N = 5 and this diagram shows the smallest case, N = 3) and section 3 (versions decide, never payloads)",
      "sim-replication-and-quorums-01 v2: step overlap (a write acknowledged by a quorum is found by every read quorum)",
    ],
    spec: {
      title: "Quorums overlap: N = 3, W = 2, R = 2",
      description:
        "Three replicas each start with kp = 3.0 at version 1. A writer sends kp = 4.3 at version 2 to all three and needs two acknowledgments. A and B apply it and acknowledge, so the write succeeds; C is 300 ms behind and still holds 3.0 at version 1, so it is stale. A reader then asks two replicas, B and C. B answers version 2 and C answers version 1, and the reader returns the higher version, 4.3. Because R + W = 4 is more than N = 3, any read group shares at least one replica with any write group; here that replica is B.",
      width: 700,
      height: 450,
      nodes: [
        { id: "writer", label: "Writer: kp = 4.3, v2\nneeds W = 2 acks", kind: "client", x: 350, y: 60, width: 220 },
        { id: "a", label: "Replica A\n4.3 (v2)", kind: "database", x: 150, y: 220, width: 150 },
        { id: "b", label: "Replica B\n4.3 (v2)", kind: "database", x: 350, y: 220, width: 150 },
        { id: "c", label: "Replica C\n3.0 (v1): stale", kind: "database", x: 550, y: 220, width: 150 },
        { id: "reader", label: "Reader\nasks R = 2", kind: "client", x: 450, y: 390, width: 150 },
        { id: "result", label: "Returns 4.3:\nhigher version", kind: "outcome", x: 160, y: 390, width: 170 },
      ],
      edges: [
        { from: "writer", to: "a", label: "ack 1", kind: "normal", labelAt: [215, 130] },
        { from: "writer", to: "b", label: "ack 2", kind: "normal", labelAt: [380, 140] },
        { from: "writer", to: "c", label: "300 ms behind", kind: "failure", labelAt: [520, 130] },
        { from: "reader", to: "b", label: "v2", kind: "normal", labelAt: [385, 305] },
        { from: "reader", to: "c", label: "v1", kind: "normal", labelAt: [520, 305] },
        { from: "reader", to: "result", label: "B and C answered", kind: "normal", labelAt: [305, 372] },
      ],
    },
  },

  "message-outcomes": {
    kind: "schematic",
    reviewedAgainst: [
      "poison-messages-and-shedding: mission (every operation ends processed, retried within a bound, quarantined, or rejected with a clear status), section 2 (classify; permanent to quarantine with payload and reason; transient gets bounded retries) and section 3 (admit up to 100, 503 for the rest)",
      "its simulation, steps 3 to 5: validation error quarantined then acknowledged; database blink stored after 2 retries (retry_limit 3); 200 requests, 100 accepted, 100 shed with 503 and Retry-After",
    ],
    spec: {
      title: "Every piece of work ends in a controlled outcome",
      description:
        "Work that arrives when 100 requests are already active is rejected at once with 503 Service Unavailable and Retry-After. Admitted work is validated first. An invalid payload is a permanent failure: it is quarantined with its original payload and the reason, then acknowledged, and is never retried. A valid payload is written. If the write succeeds, the work is processed and only then is the offset committed. If it fails with a transient error, such as a dropped database connection, it is retried, up to 3 attempts in all.",
      width: 760,
      height: 430,
      nodes: [
        { id: "admit", label: "Over the limit?\n100 active", kind: "decision", x: 380, y: 60, width: 190 },
        { id: "shed", label: "Rejected: 503\n+ Retry-After", kind: "outcome", x: 660, y: 60, width: 170 },
        { id: "valid", label: "Valid payload?", kind: "decision", x: 380, y: 190, width: 190 },
        { id: "quarantine", label: "Quarantined with\npayload + reason", kind: "outcome", x: 95, y: 190, width: 170 },
        { id: "write", label: "Write succeeds?", kind: "decision", x: 380, y: 320, width: 190 },
        { id: "processed", label: "Processed; then\ncommit offset", kind: "outcome", x: 660, y: 320, width: 170 },
        { id: "retry", label: "Retried: at most\n3 attempts", kind: "outcome", x: 95, y: 320, width: 170 },
      ],
      edges: [
        { from: "admit", to: "shed", label: "Yes: shed", kind: "failure", labelAt: [525, 44] },
        { from: "admit", to: "valid", label: "No: admitted", kind: "normal", labelAt: [440, 126] },
        { from: "valid", to: "quarantine", label: "No: permanent", kind: "failure", labelAt: [232, 174] },
        { from: "valid", to: "write", label: "Yes", kind: "normal", labelAt: [402, 256] },
        { from: "write", to: "processed", label: "Yes", kind: "normal", labelAt: [525, 304] },
        { from: "write", to: "retry", label: "Transient error", kind: "failure", labelAt: [232, 304] },
        { from: "retry", to: "write", label: "Next attempt", kind: "retry", via: [[95, 400], [380, 400]], labelAt: [240, 416] },
      ],
    },
  },

  "burn-rate-windows": {
    kind: "timeline",
    reviewedAgainst: [
      "error-budgets (issue 326): sections 5 and 6 and test_ex4_windows.py (per-minute traffic of 1,000 requests, 99.9% objective, 5- and 60-minute windows, threshold 14.4)",
      "sim-error-budgets, steps 2 to 4: the mild spike, the five-minute outage and the cleared page",
    ],
    spec: {
      title: "Two windows at 14.4x: a mild spike, an outage, and a cleared page",
      description:
        "Three moments, each judged by a 5-minute and a 60-minute window against a page threshold of 14.4. First, 5% of requests fail for five minutes: the short window burns at 50x but the hour only at about 4x, so there is no page. Second, after a clean hour, every request fails for five minutes: the short window burns at 1,000x and the hour at about 83x, so it pages; a severe spike is not suppressed. Third, five clean minutes later, the short window is back to 0x and the page condition clears, while the hour still shows about 83x: the alert has cleared, but the spent budget and the cause remain.",
      lanes: [
        { id: "errors", label: "Errors" },
        { id: "short", label: "5-min window" },
        { id: "long", label: "60-min window" },
        { id: "page", label: "Page?" },
      ],
      moments: ["Mild spike", "Five-minute outage", "Five minutes later"],
      marks: [
        { lane: "errors", at: 0, label: "5% fail\nfor 5 min", kind: "event" },
        { lane: "short", at: 0, label: "50x", kind: "observation" },
        { lane: "long", at: 0, label: "About 4x", kind: "observation" },
        { lane: "page", at: 0, label: "No: the hour\nis below 14.4", kind: "event" },
        { lane: "errors", at: 1, label: "Every request\nfails", kind: "event" },
        { lane: "short", at: 1, label: "1,000x", kind: "observation" },
        { lane: "long", at: 1, label: "About 83x", kind: "observation" },
        { lane: "page", at: 1, label: "Yes: both\nwindows agree", kind: "event" },
        { lane: "errors", at: 2, label: "Errors stop", kind: "event" },
        { lane: "short", at: 2, label: "0x", kind: "observation" },
        { lane: "long", at: 2, label: "Still about 83x", kind: "observation" },
        { lane: "page", at: 2, label: "Cleared,\nnot resolved", kind: "event" },
      ],
    },
  },

  "queue-trace-propagation": {
    kind: "sequence",
    reviewedAgainst: [
      "queue-tracing (issue 326): sections 1 to 3, freight.py and test_ex1_roundtrip.py / test_ex3_ambient.py",
      "sim-queue-tracing, steps 2 and 3: context carried in the message, and a message with none",
    ],
    spec: {
      title: "Trace context crosses the queue only inside the message",
      description:
        "In order: 1. A customer calls POST /orders, which starts the request span. 2. The API starts a publish span as a child of the request span. 3. The API sends the message to the freight queue as JSON bytes whose headers carry the publish span's context as a traceparent: this is inject. 4. Minutes later the queue delivers the same bytes to a worker in another process. 5. The worker extracts the traceparent and starts its process span with the publish span as its parent, so the trace continues. 6. The handler's spans run under the process span, and the worker resets its context in finally. 7. A message from an old producer arrives with no traceparent. 8. The worker starts a new trace for it, never a child of whatever span happens to be current.",
      participants: [
        { id: "customer", label: "Customer", kind: "client" },
        { id: "api", label: "POST /orders", kind: "service" },
        { id: "queue", label: "Freight queue", kind: "queue" },
        { id: "worker", label: "Worker", kind: "worker" },
      ],
      messages: [
        { from: "customer", to: "api", label: "Request: request span starts", kind: "normal" },
        { from: "api", to: "api", label: "Publish span, child of the request", kind: "normal" },
        { from: "api", to: "queue", label: "JSON bytes + traceparent (inject)", kind: "normal" },
        { from: "queue", to: "worker", label: "Same bytes, minutes later", kind: "normal" },
        { from: "worker", to: "worker", label: "Extract: parent = publish span", kind: "normal" },
        { from: "worker", to: "worker", label: "Handler spans; reset in finally", kind: "normal" },
        { from: "queue", to: "worker", label: "A message with no traceparent", kind: "failure" },
        { from: "worker", to: "worker", label: "New trace, not the current span", kind: "normal" },
      ],
    },
  },

  "open-loop-queue": {
    kind: "timeline",
    reviewedAgainst: [
      "green-dashboard v2 (issue 326): section 4's worked example and test_ex3_open_loop.py (due every 10 ms, service 5, 100, 5 and 5 ms; latencies 5, 100, 95 and 90)",
      "sim-green-dashboard-01, step 3: an open-loop replay measures from when each request was due",
    ],
    spec: {
      title: "Open-loop latency: measured from when each request was due",
      description:
        "One worker serves requests in order. Request 0 is due at 0 ms and finishes at 5 ms: latency 5. Request 1 is due at 10 ms and takes 100 ms of work, finishing at 110 ms: latency 100. Requests 2 and 3 are due at 20 and 30 ms while the worker is busy. Request 2 starts at 110 ms and finishes at 115 ms: latency 95, of which 90 ms was waiting. Request 3 starts at 115 ms and finishes at 120 ms: latency 90. A closed-loop client would have recorded only the service times, 5, 100, 5 and 5 ms.",
      lanes: [
        { id: "due", label: "Schedule" },
        { id: "worker", label: "Worker" },
        { id: "latency", label: "Latency" },
      ],
      moments: ["0–5 ms", "10 ms", "20–30 ms", "110 ms", "115–120 ms"],
      marks: [
        { lane: "due", at: 0, label: "R0 due", kind: "event" },
        { lane: "worker", at: 0, label: "R0: 5 ms\nof work", kind: "event" },
        { lane: "latency", at: 0, label: "R0: 5 ms", kind: "observation" },
        { lane: "due", at: 1, label: "R1 due", kind: "event" },
        { lane: "worker", at: 1, label: "R1 starts:\n100 ms of work", kind: "event" },
        { lane: "due", at: 2, label: "R2, R3 due:\nworker busy", kind: "event" },
        { lane: "worker", at: 3, label: "R1 done;\nR2 starts", kind: "event" },
        { lane: "latency", at: 3, label: "R1: 100 ms", kind: "observation" },
        { lane: "worker", at: 4, label: "R2 done at 115,\nR3 at 120", kind: "event" },
        { lane: "latency", at: 4, label: "R2: 95, R3: 90\n(closed loop: 5, 5)", kind: "observation" },
      ],
    },
  },

  "latency-histogram": {
    kind: "schematic",
    reviewedAgainst: [
      "green-dashboard v2 (issue 326): sections 2 and 5 and test_ex4_histogram.py (100 requests: 90 at 20 ms, 5 at 80, 4 at 500, 1 at 3,000; cumulative counts 90, 95, 95, 99, 100)",
      "sim-green-dashboard-01, step 2: 5% of requests over the 200 ms objective",
    ],
    spec: {
      title: "Cumulative buckets: the objective as a boundary",
      description:
        "The Outpost's 100 requests in cumulative buckets. The 25 ms bucket counts 90 requests. The 100 ms bucket counts 95, five more, the requests at 80 ms. The 200 ms bucket, the objective, still counts 95. The 500 ms bucket counts 99, four more at 500 ms, and the last bucket, +Inf, counts all 100, including the one at 3 seconds. Because 200 ms is a bucket boundary, the requests over the objective are an exact count: 100 minus 95 is 5. Histograms from different workers merge by adding the counts in each bucket.",
      width: 860,
      height: 250,
      nodes: [
        { id: "b25", label: "≤ 25 ms\n90 requests", kind: "state", x: 90, y: 70, width: 140 },
        { id: "b100", label: "≤ 100 ms\n95", kind: "state", x: 260, y: 70, width: 140 },
        { id: "b200", label: "≤ 200 ms (objective)\n95", kind: "decision", x: 430, y: 70, width: 170 },
        { id: "b500", label: "≤ 500 ms\n99", kind: "state", x: 600, y: 70, width: 140 },
        { id: "inf", label: "+Inf\n100 (all)", kind: "state", x: 770, y: 70, width: 140 },
        { id: "over", label: "Over the objective:\n100 − 95 = 5, exact", kind: "outcome", x: 430, y: 190, width: 200 },
      ],
      edges: [
        { from: "b25", to: "b100", label: "+5 at 80 ms", kind: "normal" },
        { from: "b100", to: "b200", label: "+0", kind: "normal" },
        { from: "b200", to: "b500", label: "+4 at 500 ms", kind: "failure" },
        { from: "b500", to: "inf", label: "+1 at 3 s", kind: "failure" },
        { from: "b200", to: "over", label: "Total minus this bucket", kind: "normal" },
      ],
    },
  },
};
