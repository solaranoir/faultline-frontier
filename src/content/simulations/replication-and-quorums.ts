import { SimulationSchema } from "../../schemas/simulation";

export const replicationAndQuorumsSimulation = SimulationSchema.parse({
  id: "sim-replication-and-quorums-01",
  title: "Three Copies, Three Answers",
  description:
    "Follow a three-replica key-value store with W = 2 and R = 2 through replica failures, replication lag, and a read that breaks linearizability.",
  category: "database",
  initialState:
    "Replicas A, B, and C each hold kp = 3.0 at version 1. N = 3, W = 2, R = 2, so R + W = 4 > 3.",
  learningObjective:
    "See what quorum overlap guarantees, what it does not, and how a recorded history exposes the difference.",
  steps: [
    {
      id: "quorum-write",
      title: "Quorum write with one replica slow",
      description:
        "A client writes kp = 4.3 (version 2). A and B apply it immediately; C is 300 ms behind. Two acknowledgments arrive and the write is reported successful.",
      systemState:
        "COMMITTED: A = 4.3 (v2), B = 4.3 (v2), C = 3.0 (v1, catching up).",
      metrics: { acks: 2, required: 2, stale_replicas: 1 },
      explanation:
        "The write needed two acknowledgments, not three. The slow replica does not block it.",
    },
    {
      id: "quorum-read",
      title: "Quorum read includes the stale replica",
      description:
        "A reader asks B and C. B answers 4.3 (v2); C answers 3.0 (v1). The reader returns the higher version.",
      systemState:
        "CORRECT: the read returns 4.3, because any two replicas include at least one that took the write.",
      metrics: { responses: 2, versions_seen: 2, returned_version: 2 },
      explanation:
        "R + W > N guarantees overlap: there is always one replica in common between a read group and a write group.",
    },
    {
      id: "replica-down",
      title: "One replica down, then two",
      description:
        "C crashes. A write of kp = 5.0 reaches A and B and succeeds. Then B crashes too, and the next write reaches only A.",
      systemState:
        "DEGRADED: the second write is rejected with 1 of 2 acknowledgments, but A has already stored it.",
      metrics: { replicas_up: 1, acks: 1, required: 2, partially_applied: 1 },
      explanation:
        "Quorums trade availability for consistency, and a write reported as failed may still be partly applied.",
    },
    {
      id: "replica-read",
      title: "Analytics reads a lagging replica",
      description:
        "All replicas are back. The analytics dashboard reads only from C, which is 80 ms behind, 50 ms after a new commit.",
      systemState:
        "STALE: the dashboard shows the previous value for 30 ms more; the quorum read path is unaffected.",
      metrics: { lag_ms: 80, read_at_ms: 50, stale_for_ms: 30 },
      explanation:
        "A single-replica read skips the quorum, so it can be stale. That is acceptable only if the endpoint documents it.",
    },
    {
      id: "not-linearizable",
      title: "History check: a read after a completed write",
      description:
        "The recorded history shows client X's write of 6.0 completing at t = 1.0 s. Client Y's read starts at t = 2.0 s, reaches only replicas that have not applied it yet, and returns 5.0.",
      systemState:
        "VIOLATION: no sequential order respects real time, so the history is not linearizable.",
      metrics: { write_end_s: 1, read_start_s: 2, legal_orders: 0 },
      explanation:
        "Individually, each response looked plausible. Only checking the whole concurrent history reveals the violation.",
    },
  ],
});
