import { SimulationSchema } from "../../schemas/simulation";

/** Redundancy Is Not Resilience: Proving Replica Recovery (issue 324 keeps this module's IDs). */
export const dataDistributionAndRepairSimulation = SimulationSchema.parse({
  id: "sim-data-distribution-and-repair-01",
  title: "Three Replicas, One Bad Night",
  description:
    "Take one of three replicas down, keep writing and deleting, refuse a write that can't be stored, bring it back, repair it, meet a conflict, and decide whether the cluster has converged.",
  category: "database",
  initialState:
    "Replicas a, b and c hold the same observations. Writes need W = 2 replicas up. Each key's versions come from one coordinator.",
  learningObjective:
    "See each clause of a recovery contract in action, and why a demo that replicates doesn't prove recovery.",
  steps: [
    {
      id: "outage",
      title: "Replica c goes down",
      description:
        "c stops. obs-17 is revised to kp 5.0, obs-19 is created and obs-7 is deleted.",
      systemState:
        "Each write is accepted with 2 acknowledgments. c still holds the old obs-17 and obs-7, and no obs-19.",
      metrics: { replicas_up: 2, acks: 2, c_stale: 2, c_missing: 1 },
      explanation:
        "A down replica applies nothing. The delete is a tombstone on a and b, so it can be repaired later.",
    },
    {
      id: "refused",
      title: "Too few replicas",
      description:
        "b also goes down; a client writes obs-17 = kp 6.0.",
      systemState:
        "REFUSED: 1 replica up, 2 needed. Nothing is applied and no version is used.",
      metrics: { replicas_up: 1, applied: 0, versions_used: 0 },
      explanation:
        "Write acceptance is part of the contract. A demo that returns '0 acknowledgments' without an error has none.",
    },
    {
      id: "recover",
      title: "c comes back, then repair",
      description:
        "b and c recover. Recovery alone changes nothing; then anti-entropy runs.",
      systemState:
        "Repair writes 3 copies to c: 2 stale (obs-17 and the obs-7 tombstone) and 1 missing (obs-19). A second pass writes 0.",
      metrics: { stale: 2, missing: 1, second_pass: 0 },
      explanation:
        "Count repairs exactly and run repair twice: the second pass proves idempotence.",
    },
    {
      id: "conflict",
      title: "A same-version conflict",
      description:
        "A partitioned writer left obs-9 at version 4 with different values on a and b.",
      systemState:
        "Repair reports obs-9 as a conflict, leaves both copies and repairs everything else. A new write at version 5 resolves it.",
      metrics: { conflicts: 1, settled_by_value: 0 },
      explanation:
        "The newest version can't win when there are two. Report it; resolve it with a later write or a policy.",
    },
    {
      id: "converged",
      title: "Converged?",
      description:
        "c goes down again just after the cluster agrees.",
      systemState:
        "Not converged: the replicas that are up agree, but c is down.",
      metrics: { replicas_up: 2, converged: 0 },
      explanation:
        "Convergence means every replica is up and identical. 'All the replicas I can see agree' is true during an outage.",
    },
  ],
});
