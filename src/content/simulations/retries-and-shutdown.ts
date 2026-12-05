import { SimulationSchema } from "../../schemas/simulation";

export const retriesAndShutdownSimulation = SimulationSchema.parse({
  id: "sim-retries-and-shutdown-01",
  title: "The Payment That Happened Twice",
  description:
    "Follow a payment whose response is lost, a late retry after the idempotency key expires, a retry storm, and a deploy that interrupts a batch.",
  category: "reliability",
  initialState:
    "The payments API stores idempotency keys for 24 hours. Payments have a payment_id, and 1,000 mobile clients talk to it.",
  learningObjective:
    "See why expiring keys need durable constraints, why retries need jitter, and why graceful shutdown still needs idempotency.",
  steps: [
    {
      id: "lost-response",
      title: "Committed, but the client never heard",
      description:
        "pay_789 commits. The connection drops before the response arrives. The client retries with the same idempotency key a few seconds later.",
      systemState:
        "SAFE: the key is still cached, so the retry gets the stored \"charged\" result without charging again.",
      metrics: { charges: 1, retries: 1, cache_hits: 1 },
      explanation:
        "The idempotency key turns an uncertain success into a repeatable answer.",
    },
    {
      id: "late-retry",
      title: "The retry 25 hours later",
      description:
        "An offline client finally retries pay_789 after 25 hours. The cache entry expired an hour ago.",
      systemState:
        "SAFE, BARELY: the cache misses, the INSERT hits the payment_id PRIMARY KEY, and the API answers \"already_charged\".",
      metrics: { charges: 1, cache_hits: 0, unique_violations: 1 },
      explanation:
        "The cache is a fast path. The durable business constraint is what actually prevents the double charge.",
    },
    {
      id: "storm",
      title: "1,000 clients, no jitter",
      description:
        "The payments database restarts. Every client backs off exactly 4 s on its third attempt.",
      systemState:
        "STORM: all 1,000 retries land in the same 100 ms window and knock the recovering database over again.",
      metrics: { clients: 1000, busiest_100ms: 1000 },
      explanation:
        "Plain exponential backoff keeps clients synchronized.",
    },
    {
      id: "jitter",
      title: "Same outage, full jitter",
      description:
        "Clients pick a random delay between 0 and 4 s instead, and none retries earlier than the Retry-After header asks.",
      systemState:
        "SPREAD: the busiest 100 ms window holds 34 retries; the database recovers.",
      metrics: { clients: 1000, busiest_100ms: 34 },
      explanation:
        "Randomizing the delay turns a wave into a trickle.",
    },
    {
      id: "deploy",
      title: "SIGTERM in the middle of a batch",
      description:
        "A rolling deploy sends SIGTERM while a worker is on message 11 of 50. It stops taking new messages, finishes message 11, acks it, and exits. The new pod processes the remaining 39.",
      systemState:
        "CLEAN: 50 observations stored once each; nothing lost, nothing duplicated.",
      metrics: { messages: 50, acked_by_old_pod: 11, acked_by_new_pod: 39, duplicates: 0 },
      explanation:
        "If the grace period had expired mid-message, that message would be replayed, so the store must be idempotent too.",
    },
  ],
});
