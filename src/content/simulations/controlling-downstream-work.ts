import { SimulationSchema } from "../../schemas/simulation";

export const controllingDownstreamWorkSimulation = SimulationSchema.parse({
  id: "sim-controlling-downstream-work-01",
  title: "One Request, Twenty-Seven Calls",
  description:
    "Follow a Solar Data API outage as retries multiply, a cache expiry triggers a stampede, and a fixed concurrency limit meets a changing dependency.",
  category: "reliability",
  initialState:
    "Requests flow Edge Proxy → API Gateway → Propagation Service → Solar Data API. Each of the three callers retries 3 times. The solar flux index is cached for 60 s.",
  learningObjective:
    "See how work expands downstream, and how retry budgets, coalescing, and adaptive limits keep it in check.",
  steps: [
    {
      id: "amplify",
      title: "Retries at every layer",
      description:
        "The Solar Data API returns errors. One incoming request is retried 3 times by each of three layers.",
      systemState:
        "AMPLIFIED: 27 calls reach the failing API for every user request.",
      metrics: { layers: 3, attempts_per_layer: 3, downstream_calls: 27 },
      explanation:
        "Retries multiply across layers, exactly when the dependency can least afford it.",
    },
    {
      id: "budget",
      title: "A shared retry budget",
      description:
        "Each incoming request carries a budget of 2 retries shared by all layers.",
      systemState:
        "CAPPED: 3 calls per user request (1 try + 2 retries).",
      metrics: { retry_budget: 2, downstream_calls: 3 },
      explanation:
        "First attempts are free; retries come from one shared pool.",
    },
    {
      id: "stampede",
      title: "The cache entry expires",
      description:
        "100 requests for the solar flux index arrive in the same 50 ms, just after its cache entry expired.",
      systemState:
        "STAMPEDE: 100 identical calls hit the provider at once.",
      metrics: { requests: 100, provider_calls: 100 },
      explanation:
        "Every cache miss independently decides to fetch.",
    },
    {
      id: "coalesce",
      title: "Singleflight",
      description:
        "The first miss starts one fetch; the other 99 await the same result. One waiter disconnects midway.",
      systemState:
        "COALESCED: 1 provider call answers 99 callers; the disconnected caller does not cancel the shared fetch.",
      metrics: { requests: 100, provider_calls: 1, answered: 99, cancelled_waiters: 1 },
      explanation:
        "Coalescing protects the dependency, provided errors and cancellation are handled.",
    },
    {
      id: "aimd",
      title: "The model service degrades",
      description:
        "The propagation model's capacity drops from 20 concurrent calls to 5. An AIMD limiter halves its limit whenever latency exceeds 100 ms and adds 1 otherwise.",
      systemState:
        "ADAPTED: the limit halves to 10 on the first slow observation, then cycles between 5 and 11 around the new capacity; when capacity returns it climbs back one step at a time.",
      metrics: { start_limit: 20, overload_low: 5, overload_high: 11, capacity: 5, max_step_up: 1 },
      explanation:
        "Back off fast, probe slowly, and test that the oscillation stays bounded.",
    },
  ],
});
