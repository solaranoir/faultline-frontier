import { SimulationSchema } from "../../schemas/simulation";

/** Yesterday's Orders: Version-Aware Caching (issue 330). */
export const yesterdaysOrdersSimulation = SimulationSchema.parse({
  id: "sim-yesterdays-orders",
  title: "Yesterday's Orders",
  description:
    "Follow the order desk's policy cache through a mutated cached dict, a publish, eviction, two workers and a burst of async misses.",
  category: "reliability",
  initialState:
    "get_policy(version) is wrapped in lru_cache and returns a dict. Version 3 is current. Two worker processes serve requests, and each has its own cache.",
  learningObjective:
    "See why a versioned key is not enough, and how frozen values, a separate current-version lookup and single-flight loading fix the rest.",
  steps: [
    {
      id: "mutated",
      title: "One request changes the cached dict",
      description:
        "A request sets policy['max_retries'] = 0 for its own call. The dict it changed is the cached one.",
      systemState:
        "CORRUPTED: every later request on this worker gets max_retries 0.",
      metrics: { cached_max_retries: 0, published_max_retries: 3, affected_requests: 1200 },
      explanation:
        "The key was versioned and correct. The value was shared and mutable, so one caller changed it for everyone.",
    },
    {
      id: "frozen",
      title: "Return a frozen Policy",
      description:
        "get_policy now returns a frozen dataclass with regions as a tuple. The same request tries the same change.",
      systemState:
        "REFUSED: FrozenInstanceError; the cached Policy is unchanged.",
      metrics: { cached_max_retries: 3, mutation_errors: 1, affected_requests: 0 },
      explanation:
        "The request must build its own variant, for example with dataclasses.replace, instead of editing the shared one.",
    },
    {
      id: "publish",
      title: "Version 4 is published",
      description:
        "The current-version lookup is read every time; policies are cached by (name, version).",
      systemState:
        "PICKED UP: the next request loads version 4; version 3 stays cached for a rollback.",
      metrics: { current_version: 4, policy_loads: 2, version_lookups: 3 },
      explanation:
        "Discovering the current version and caching what a version names are separate jobs with separate lifetimes.",
    },
    {
      id: "workers",
      title: "Two workers, two caches",
      description:
        "An operator clears the cache on worker 1 after a bad publish. Worker 2 was not touched.",
      systemState:
        "SPLIT: worker 1 reloads; worker 2 keeps serving its cached entry.",
      metrics: { workers: 2, caches_cleared: 1, stale_workers: 1 },
      explanation:
        "lru_cache lives in one process. Invalidating across processes needs a shared signal or a short lifetime.",
    },
    {
      id: "burst",
      title: "Five tasks miss at once",
      description:
        "After a deploy, five async tasks ask for version 4 at the same moment, and the first fetch fails.",
      systemState:
        "ONE FETCH, NO CACHED FAILURE: all five waiters get the error; the next request fetches again and succeeds.",
      metrics: { concurrent_callers: 5, fetches: 2, cached_failures: 0 },
      explanation:
        "Single flight shares one in-flight Task per key and removes it when it finishes, so a failure is never remembered.",
    },
  ],
});
