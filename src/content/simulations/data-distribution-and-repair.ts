import { SimulationSchema } from "../../schemas/simulation";

export const dataDistributionAndRepairSimulation = SimulationSchema.parse({
  id: "sim-data-distribution-and-repair-01",
  title: "The Fifth Node and the Missing Updates",
  description:
    "Grow a four-node cluster, take a replica offline, bring it back, and answer a forecast request while one provider is down.",
  category: "database",
  initialState:
    "10,000 observations are spread across nodes n1 to n4 on a consistent-hash ring with 100 virtual nodes each. Every key has three replicas.",
  learningObjective:
    "See how partitioning limits data movement, why replicas need active repair, and how to make partial results visible.",
  steps: [
    {
      id: "modulo",
      title: "Scaling with modulo partitioning",
      description:
        "Ownership is hash(key) % nodes. Node n5 joins, so the divisor changes from 4 to 5.",
      systemState:
        "CHURN: 8,061 of 10,000 keys change owner and must be copied while traffic continues.",
      metrics: { nodes: 5, keys_moved: 8061, moved_pct: 80.6 },
      explanation:
        "Changing the node count reshuffles almost everything, because nearly every key's remainder changes.",
    },
    {
      id: "ring",
      title: "Scaling with a hash ring",
      description:
        "The same change on the consistent-hash ring: n5's virtual nodes take over the arcs just before them.",
      systemState:
        "CALM: 1,673 keys move, all of them to n5; no key moves between old nodes.",
      metrics: { nodes: 5, keys_moved: 1673, moved_pct: 16.7 },
      explanation:
        "Only the keys the new node is responsible for move, which is close to the ideal one fifth.",
    },
    {
      id: "outage",
      title: "Replica B misses two updates",
      description:
        "Replica B is partitioned away while observation_42 is written twice on A and C (versions 4 and 5).",
      systemState:
        "DIVERGED: A = v5, B = v3, C = v5. Writes keep succeeding on the healthy replicas.",
      metrics: { replicas_up: 2, stale_records: 1, stale_versions_behind: 2 },
      explanation:
        "New writes go to the replicas that are up. Nothing will ever rewrite observation_42 on B by accident.",
    },
    {
      id: "anti-entropy",
      title: "Anti-entropy repairs B",
      description:
        "B reconnects. Anti-entropy compares 16 bucket digests, finds one mismatched bucket, compares only its keys, and copies v5 to B. A second pass finds nothing.",
      systemState:
        "CONVERGED: A = B = C = v5; the repeat run repaired 0 records.",
      metrics: { digests_compared: 16, buckets_mismatched: 1, repaired: 1, repeat_repairs: 0 },
      explanation:
        "Digests make detection cheap, and an idempotent repair can safely run on a schedule.",
    },
    {
      id: "partial",
      title: "The geomagnetic provider times out",
      description:
        "A forecast request calls three providers with a per-provider timeout. Solar and propagation answer; geomagnetic does not.",
      systemState:
        "DEGRADED, VISIBLY: 200 with data from two sources, missing = {geomagnetic: timeout}, complete = false.",
      metrics: { providers: 3, answered: 2, complete: 0 },
      explanation:
        "Partial results are only useful if the consumer can tell they are partial.",
    },
  ],
});
