import { SimulationSchema } from "../../schemas/simulation";

export const adaptiveLimitsSimulation = SimulationSchema.parse({
  id: "sim-adaptive-limits-01",
  title: "A Partial Outage, Two Ways",
  description:
    "The database degrades for a minute. Follow the same incident with a fixed pool and unlimited retries, then with an adaptive limit and a retry budget.",
  category: "reliability",
  initialState:
    "The API sends up to 40 concurrent queries to the database. Healthy p95 latency is 100 ms. At minute 1 the database degrades: its useful throughput now peaks at about 20 concurrent queries.",
  learningObjective:
    "See how unlimited retries and a larger pool feed an outage, and how an adaptive limit with a retry budget lets the database recover.",
  steps: [
    {
      id: "degrade",
      title: "The database slows down",
      description: "Latency rises and the first requests time out. Every client retries up to three times.",
      systemState: "AMPLIFYING: retries add more load than the original traffic.",
      metrics: { concurrency_limit: 40, p95_ms: 900, retries_per_original: 1.6, timeouts_per_s: 120 },
      explanation: "Each timeout produces more work for the dependency that is timing out.",
    },
    {
      id: "bigger-pool",
      title: "Someone raises the pool to 80",
      description: "More concurrent queries reach a database that is already past its best concurrency.",
      systemState: "WORSE: lock waits grow and throughput falls below what 20 queries achieved.",
      metrics: { concurrency_limit: 80, p95_ms: 2400, db_useful_qps: 110, timeouts_per_s: 260 },
      explanation: "Past the throughput peak, each extra concurrent query slows down all the others.",
    },
    {
      id: "adaptive",
      title: "Replay with an adaptive limit",
      description: "Each timeout halves the limit; each success adds one. Requests already running are allowed to finish.",
      systemState: "BACKING OFF: the limit settles between 15 and 30; excess requests get a fast 503.",
      metrics: { concurrency_limit: 20, p95_ms: 240, db_useful_qps: 190, rejected_per_s: 60 },
      explanation: "Rejecting quickly at the client is cheaper for everyone than timing out at the database.",
    },
    {
      id: "budget",
      title: "Add a 10% retry budget",
      description: "Retries may be at most 10% of original requests. Once the budget is empty, failures are returned at once.",
      systemState: "CONTAINED: retry traffic is capped; most failures fail fast.",
      metrics: { retries_per_original: 0.1, failed_fast_per_s: 45, timeouts_per_s: 8 },
      explanation: "A budget keeps retries useful for occasional failures without letting them fuel an outage.",
    },
    {
      id: "recover",
      title: "The database recovers",
      description: "Latency drops back to 100 ms. Successes raise the limit by one at a time.",
      systemState: "RECOVERING: the limit climbs gradually back toward 40, with no burst to knock it over again.",
      metrics: { concurrency_limit: 38, p95_ms: 110, db_useful_qps: 380, rejected_per_s: 0 },
      explanation: "Slow increase after a fast decrease is what keeps recovery from turning into another outage.",
    },
  ],
});
