import { SimulationSchema } from "../../schemas/simulation";

/** The Fifth Outpost: Consistent Hashing and Data Placement (issue 324). */
export const fifthOutpostSimulation = SimulationSchema.parse({
  id: "sim-fifth-outpost",
  title: "The Fifth Node",
  description:
    "Grow the Radio Atlas from four storage nodes to five, with modulo placement and then a hash ring, and watch where 10,000 keys go, what an exact match and a wraparound do, and what an outage doesn't change.",
  category: "database",
  initialState:
    "Four nodes, n1 to n4, hold 10,000 callsign keys. Positions come from SHA-256, the same in every process.",
  learningObjective:
    "See why modulo placement reshuffles almost everything, how ring rules decide every key, why virtual nodes are about balance, and why an outage isn't a membership change.",
  steps: [
    {
      id: "modulo",
      title: "Scaling with modulo placement",
      description:
        "The cluster grows to five nodes; keys are placed by position % 5 instead of position % 4.",
      systemState:
        "8,061 of 10,000 keys (80.6%) change owner. Nearly every key must be copied somewhere new.",
      metrics: { nodes: 5, keys_moved: 8061, moved_pct: 80.6 },
      explanation:
        "Changing the modulus changes almost every remainder. Modulo placement turns every resize into a reshuffle.",
    },
    {
      id: "ring",
      title: "Scaling with a hash ring",
      description:
        "The same growth on a ring with 100 virtual nodes per node: n5 adds its points.",
      systemState:
        "1,673 keys (16.7%) move, all of them to n5. No key moves between n1 and n4.",
      metrics: { nodes: 5, keys_moved: 1673, moved_pct: 16.7, moved_between_old_nodes: 0 },
      explanation:
        "A newcomer only takes keys from the arcs its points split. That invariant can be tested over every key.",
    },
    {
      id: "edges",
      title: "An exact match and a wraparound",
      description:
        "Key A hashes exactly onto one of n2's points; key B hashes above the highest point on the ring.",
      systemState:
        "A belongs to n2. B wraps around to the owner of the lowest point.",
      metrics: { exact_matches_owned_by_n2: 1, wrapped_keys: 1 },
      explanation:
        "Exact matches and wraparound are rules, not details: bisect_right or a missing modulo puts these keys on the wrong node.",
    },
    {
      id: "balance",
      title: "One point per node",
      description:
        "The four-node ring is rebuilt with a single point per node.",
      systemState:
        "The nodes hold 758, 2,385, 3,230 and 3,627 keys. With 100 points each, the spread was 2,394 to 2,632.",
      metrics: { min_keys: 758, max_keys: 3627, vnodes: 1 },
      explanation:
        "Consistent hashing limits movement; virtual nodes (or weights) are what balance the load.",
    },
    {
      id: "outage",
      title: "A node goes down",
      description:
        "n3 stops answering for two minutes. The ring is not rebuilt.",
      systemState:
        "n3 still owns its keys. Requests for them go to the next nodes on each key's preference list until n3 returns.",
      metrics: { ring_changed: 0, keys_migrated: 0, keys_served_by_fallback: 1898 },
      explanation:
        "An outage is not a membership change. Rebuilding the ring for a blip would cause two migrations.",
    },
  ],
});
