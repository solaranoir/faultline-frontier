import { SimulationSchema } from "../../schemas/simulation";

/** Copies Have Obligations: Quorum Reads and Writes (issue 334 keeps this module's IDs). */
export const replicationAndQuorumsSimulation = SimulationSchema.parse({
  id: "sim-replication-and-quorums-01",
  title: "Five Copies, One Question",
  description:
    "Write a solar observation to five replicas with W = 3 and R = 3, then lose replicas, fail a write, tie two versions and catch two reads disagreeing about order.",
  category: "database",
  initialState:
    "Five replicas, r0 to r4, each holding obs-17 = kp 4.3 at version 1. Writes wait for three acknowledgments; reads ask three replicas and keep the highest version.",
  learningObjective:
    "See what quorum overlap guarantees, what a failed write leaves behind, why versions must decide, and why overlap is not linearizability.",
  steps: [
    {
      id: "overlap",
      title: "A quorum write with two replicas down",
      description:
        "r3 and r4 are down. The coordinator writes kp 5.0 at version 2; r0, r1 and r2 acknowledge.",
      systemState:
        "OK: 3 of 3 acknowledgments. When r3 and r4 return, all 10 possible read quorums include at least one replica with version 2.",
      metrics: { acks: 3, read_quorums_checked: 10, quorums_missing_the_write: 0 },
      explanation:
        "R + W = 6 > 5: any three replicas share at least one with any other three.",
    },
    {
      id: "partial",
      title: "Three replicas down",
      description:
        "r2, r3 and r4 are down. The coordinator writes kp 6.1 at version 3; only r0 and r1 apply it.",
      systemState:
        "FAILED: 2 of 3 acknowledgments, and the client is told so. r0 and r1 keep version 3.",
      metrics: { acks: 2, replicas_holding_failed_write: 2, rolled_back: 0 },
      explanation:
        "A failed quorum write is not undone. When the replicas recover, a read quorum that includes r0 returns kp 6.1.",
    },
    {
      id: "tie",
      title: "Two writers, one version",
      description:
        "With W lowered to 2, writer A puts kp 4.3 on r0 and r1 at version 4 while writer B puts kp 10.0 on r3 and r4, also at version 4.",
      systemState:
        "CONFLICT: a read of r0, r2 and r4 finds two values under version 4. max() on (version, value) tuples would have picked kp 4.3 because '4' sorts after '1'.",
      metrics: { writes_succeeded: 2, values_at_version_4: 2, conflicts_reported: 1 },
      explanation:
        "Versions decide; payloads never do. Equal versions with different values are a conflict to resolve on purpose.",
    },
    {
      id: "inversion",
      title: "Two reads, wrong order",
      description:
        "A write of kp 7.0 at version 5 has reached only r0. Reader A asks r0, r1, r2 and finishes; reader B then asks r2, r3, r4.",
      systemState:
        "INVERSION: A reads kp 7.0, then B reads kp 6.1. Both quorums overlapped; the history still runs newer, then older.",
      metrics: { reads: 2, newer_then_older: 1, linearizable: 0 },
      explanation:
        "Overlap promises that a read meets every completed write's quorum, not that reads agree on order while a write is in flight.",
    },
    {
      id: "repair",
      title: "Read repair",
      description:
        "The same history, but reader A writes kp 7.0 back to r1 and r2 before answering.",
      systemState:
        "CONSISTENT: B's quorum includes r2 and reads kp 7.0.",
      metrics: { replicas_repaired: 2, newer_then_older: 0 },
      explanation:
        "Writing back before answering closes this inversion for a single writer. Several writers also need a version-discovery phase; richer operations need consensus.",
    },
  ],
});
