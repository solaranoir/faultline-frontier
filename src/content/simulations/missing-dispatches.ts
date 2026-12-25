import { SimulationSchema } from "../../schemas/simulation";

/** The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair (issue 324; read repair added in issue 343). */
export const missingDispatchesSimulation = SimulationSchema.parse({
  id: "sim-missing-dispatches",
  title: "The Replica That Missed an Hour",
  description:
    "Replica B comes back from an hour offline. Find what it missed with 16 digests, repair it, meet a conflict, and see a deletion come back to life twice.",
  category: "database",
  initialState:
    "Replicas A and B each hold 1,000 observations at version 1. B goes offline for an hour.",
  learningObjective:
    "See why divergent replicas need active repair, how digests narrow the search, why ties need a policy and deletions need tombstones.",
  steps: [
    {
      id: "outage",
      title: "Replica B misses two updates",
      description:
        "While B is offline, observation_42 goes from version 3 to version 5 on A, and observation_1001 is created.",
      systemState:
        "B comes back holding observation_42 at version 3 and no observation_1001. No new write will touch either.",
      metrics: { replicas_up: 2, stale_records: 1, missing_records: 1 },
      explanation:
        "Writes only fix the records they touch. Records nobody writes again stay wrong until something compares the replicas.",
    },
    {
      id: "anti-entropy",
      title: "Sixteen digests",
      description:
        "A and B each hash their records into 16 buckets and exchange the digests.",
      systemState:
        "Two buckets differ. Only the keys in those buckets are compared; 2 records are copied to B.",
      metrics: { digests_compared: 16, buckets_mismatched: 2, repaired: 2, repeat_repairs: 0 },
      explanation:
        "Digests cut network transfer to the differences. Each replica still hashes every record locally.",
    },
    {
      id: "conflict",
      title: "Two records, one version",
      description:
        "During a partition, A and B both accepted version 4 of observation_9 with different values.",
      systemState:
        "Repair reports a conflict and leaves both copies alone. The other repairs go ahead.",
      metrics: { conflicts: 1, repaired: 0 },
      explanation:
        "Highest-version-wins can't choose between two highest versions. The conflict goes to a policy, never to a comparison of values.",
    },
    {
      id: "resurrect",
      title: "A delete by removal",
      description:
        "obs-7 is deleted on A by removing the key while B is still offline. B returns.",
      systemState:
        "Repair finds obs-7 on B and missing on A, and copies it back. The deleted observation is resurrected.",
      metrics: { deleted: 1, resurrected: 1 },
      explanation:
        "Absent is not deleted. A tombstone, a deletion with a version, spreads like a write and beats the older value.",
    },
    {
      id: "purge",
      title: "A tombstone purged too early",
      description:
        "This time A records the delete as a tombstone, then purges it after one minute, before B returns.",
      systemState:
        "B's old copy comes back again: nothing is left to say it was deleted.",
      metrics: { tombstones_purged: 1, resurrected: 1 },
      explanation:
        "Keep tombstones longer than any replica can be away, like Cassandra's gc_grace_seconds.",
    },
  ],
});
