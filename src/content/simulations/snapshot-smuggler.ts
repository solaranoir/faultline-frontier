import { SimulationSchema } from "../../schemas/simulation";

export const snapshotSmugglerSimulation = SimulationSchema.parse({
  id: "sim-snapshot-smuggler-01",
  title: "The Snapshot Smuggler",
  description:
    "Run a balance migration three ways, and see which handoff between snapshot and change stream ends equal to the source.",
  category: "database",
  initialState:
    "The source holds A v4 balance 100 and B v2 balance 50. The migration snapshots the table into a new read model, then follows the change stream. While the snapshot is reading, A is updated to v5 balance 120.",
  learningObjective:
    "See why the consumer must subscribe before the snapshot, apply both sources through one version guard, and keep deletes as tombstones.",
  steps: [
    {
      id: "late",
      title: "Subscribe after the snapshot",
      description: "The snapshot copies A v4 and B v2. The consumer subscribes once it finishes, after A v5 was already emitted.",
      systemState: "LOST: read model A = v4 balance 100; source A = v5 balance 120.",
      metrics: { source_version_a: 5, model_version_a: 4, missed_changes: 1 },
      explanation: "The change happened in the gap between the snapshot read and the subscription.",
    },
    {
      id: "blind",
      title: "Subscribe first, copy blindly",
      description: "The stream applies A v5 at once. Then the snapshot load writes its A v4 row over it.",
      systemState: "REWOUND: read model A = v4 balance 100, after briefly showing v5.",
      metrics: { source_version_a: 5, model_version_a: 4, overwritten_changes: 1 },
      explanation: "The data arrived, but an older row replaced it. Every check said the load succeeded.",
    },
    {
      id: "guarded",
      title: "Subscribe first, guard every write",
      description: "The stream applies A v5. The snapshot's A v4 is not newer, so it is refused; B v2 and the boundary event B v2 resolve to one write.",
      systemState: "CORRECT: read model equals the source.",
      metrics: { source_version_a: 5, model_version_a: 5, stale_writes_refused: 2 },
      explanation: "With one rule for both sources, arrival order no longer matters.",
    },
    {
      id: "delete",
      title: "A delete, then a late update",
      description: "B is deleted at v4. A redelivered update B v3 arrives afterwards.",
      systemState: "HIDDEN: the tombstone B v4 refuses v3; B stays deleted.",
      metrics: { tombstones: 1, resurrected_records: 0 },
      explanation: "Removing the row instead would let the late v3 update bring B back.",
    },
    {
      id: "conflict",
      title: "Two writers, one version",
      description: "Two consumers read A at v5. One writes v6, the other v7, both with put_if_version(expected 5).",
      systemState: "RESOLVED: v6 wins the race; the v7 writer re-reads v6 and writes v7.",
      metrics: { conflicts: 1, retries: 1, final_version_a: 7 },
      explanation: "A failed conditional write is neither stale nor success. Read again and decide again.",
    },
  ],
});
