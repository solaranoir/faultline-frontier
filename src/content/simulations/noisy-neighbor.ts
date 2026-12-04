import { SimulationSchema } from "../../schemas/simulation";

export const noisyNeighborSimulation = SimulationSchema.parse({
  id: "sim-noisy-neighbor-01",
  title: "The Noisy Neighbor",
  description:
    "One tenant starts a bulk backfill on a shared API. Apply one fairness policy at a time and watch what a small tenant experiences.",
  category: "concurrency",
  initialState:
    "The API runs at most 20 requests at once, and each takes 100 ms. Tenant A queues 100 requests at once; tenant B sends 2 requests a second.",
  learningObjective:
    "See that a global limit protects the service but not its tenants, and how per-tenant limits, round-robin, and cost-aware scheduling each change who waits.",
  steps: [
    {
      id: "global-only",
      title: "Global limit only",
      description: "Requests are served in arrival order. B's request arrives just after A's 100.",
      systemState: "STARVED: B waits behind all of A's backlog.",
      metrics: { a_in_flight: 20, b_queue_wait_ms: 500, a_queue_wait_ms: 500, service_healthy: 1 },
      explanation: "The service is fine by every global metric; tenant B experiences an outage.",
    },
    {
      id: "per-tenant",
      title: "Per-tenant limit of 15",
      description: "A may hold at most 15 of the 20 slots, so 5 are always available to someone else.",
      systemState: "FAIR ENOUGH: B starts immediately; A's backfill takes a little longer.",
      metrics: { a_in_flight: 15, b_queue_wait_ms: 0, a_queue_wait_ms: 667, service_healthy: 1 },
      explanation: "A pays about a third more time for its backlog so that B pays nothing.",
    },
    {
      id: "round-robin",
      title: "Round-robin between tenants",
      description: "Each free slot goes to the next tenant in the rotation that has work waiting.",
      systemState: "TURNS: B is served on its next turn, never more than one request behind A.",
      metrics: { a_in_flight: 19, b_queue_wait_ms: 0, rotation_length: 2, service_healthy: 1 },
      explanation: "Round-robin shares turns, which is fair as long as jobs cost about the same.",
    },
    {
      id: "unequal-cost",
      title: "A's jobs get ten times heavier",
      description: "A's backfill switches to 1,000 ms reports while B's requests stay at 100 ms.",
      systemState: "TURNS ARE NOT TIME: A now gets about 90% of the worker time from equal turns.",
      metrics: { a_share_percent: 91, b_share_percent: 9, b_queue_wait_ms: 900 },
      explanation: "When costs differ, fairness has to be measured in work, not in turns.",
    },
    {
      id: "deficit",
      title: "Deficit round-robin",
      description: "Each turn grants 100 ms of credit; a job runs when the tenant's credit covers it.",
      systemState: "SHARED WORK: while both have work waiting, each gets about half the worker time.",
      metrics: { a_share_percent: 50, b_share_percent: 50, b_queue_wait_ms: 100 },
      explanation: "A weight per tenant is just a larger or smaller credit per turn.",
    },
  ],
});
