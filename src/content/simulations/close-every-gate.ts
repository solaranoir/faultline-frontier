import { SimulationSchema } from "../../schemas/simulation";

/** Close Every Gate: Dynamic Async Resource Management with AsyncExitStack (issue 324). */
export const closeEveryGateSimulation = SimulationSchema.parse({
  id: "sim-close-every-gate",
  title: "Three Shards, Every Way Out",
  description:
    "Open one connection per shard on an AsyncExitStack, then leave the block every way there is: success, a refused connection, failing work, cancellation and a connection that won't close.",
  category: "concurrency",
  initialState:
    "The repair job reads three shards from the cluster map and opens db1, db2 and db3 on one AsyncExitStack. A metrics flush is registered first.",
  learningObjective:
    "See the stack close newest first on every exit path, why a failed open isn't closed, which exception the caller sees, and how ownership moves with pop_all().",
  steps: [
    {
      id: "success",
      title: "Everything opens",
      description:
        "db1, db2 and db3 open; the query runs; the block exits normally.",
      systemState:
        "Closed in reverse: db3, db2, db1, then the metrics flush.",
      metrics: { opened: 3, closed: 3, flushes_after_last_close: 1 },
      explanation:
        "The last resource opened is the first closed. A callback registered first runs last.",
    },
    {
      id: "refused",
      title: "db3 refuses",
      description:
        "db1 and db2 open; db3 raises ConnectionError in __aenter__.",
      systemState:
        "db2 and db1 close, the flush runs and the ConnectionError propagates. db3 is never closed.",
      metrics: { opened: 2, closed: 2, closed_failed_open: 0 },
      explanation:
        "Only context managers whose __aenter__ succeeded are pushed onto the stack.",
    },
    {
      id: "work-fails",
      title: "The query raises",
      description:
        "All three open, then the query raises ValueError.",
      systemState:
        "All three close and the same ValueError object reaches the caller.",
      metrics: { closed: 3, exception_replaced: 0 },
      explanation:
        "The stack doesn't swallow or wrap the block's exception unless an exit returns True.",
    },
    {
      id: "cancelled",
      title: "The job is cancelled",
      description:
        "The task running the query is cancelled while it waits on db2.",
      systemState:
        "CancelledError unwinds the stack: db3, db2, db1 close, the flush runs.",
      metrics: { closed: 3, cancellation_propagated: 1 },
      explanation:
        "Cancellation is an exit like any other; it never leaks a connection.",
    },
    {
      id: "close-fails",
      title: "db2 won't close",
      description:
        "The query raises ValueError, then db2's close raises OSError.",
      systemState:
        "db1 still closes and the flush still runs. The caller sees the OSError, with the ValueError as its __context__.",
      metrics: { closed: 3, errors_chained: 1 },
      explanation:
        "A failing exit doesn't stop the others, and the original failure isn't lost.",
    },
  ],
});
