import { SimulationSchema } from "../../schemas/simulation";

/** The Late Dispatch: Replication Lag and Read Consistency (issue 334). */
export const lateDispatchSimulation = SimulationSchema.parse({
  id: "sim-late-dispatch",
  title: "Eighty Milliseconds Behind",
  description:
    "Follow a revised solar observation from the primary to two replicas with different lag: a stale read, a missing key, a correction that overtakes its revision, a dashboard that goes back in time, and a barrier that holds.",
  category: "database",
  initialState:
    "The primary numbers each commit with an LSN. Replica fast receives entries after 10 ms; replica slow after 500 ms, sometimes out of order. obs-17 = kp 4.3 is at LSN 1 everywhere.",
  learningObjective:
    "See the four shapes of replication lag, why sessions and version barriers beat fixed windows, and why every wait needs a bound and a fallback.",
  steps: [
    {
      id: "stale",
      title: "A revision in flight",
      description:
        "At t = 0 the primary revises obs-17 to kp 5.0 (LSN 2). At t = 50 ms analytics reads replica slow.",
      systemState:
        "STALE: slow answers kp 4.3, its last applied value, without any error.",
      metrics: { primary_lsn: 2, slow_applied_lsn: 1, stale_reads: 1 },
      explanation:
        "A lagging replica tells the truth about the past. Nothing in the answer says it is old.",
    },
    {
      id: "missing",
      title: "A key that isn't there yet",
      description:
        "obs-18 is created at LSN 3; a report queries slow at once.",
      systemState:
        "MISSING: slow has no obs-18. 'Not found' meant 'not yet'.",
      metrics: { primary_lsn: 3, slow_applied_lsn: 1, missing_keys: 1 },
      explanation:
        "Absence on a replica is not evidence of absence on the primary.",
    },
    {
      id: "order",
      title: "A correction overtakes the revision",
      description:
        "LSN 4 corrects obs-17 to kp 5.2 and reaches slow before LSN 2.",
      systemState:
        "HELD: slow buffers LSN 4 until LSNs 2 and 3 arrive, then applies all three in order.",
      metrics: { buffered: 1, applied_out_of_order: 0, final_value_correct: 1 },
      explanation:
        "Applying whatever arrives would let the late LSN 2 overwrite the correction forever.",
    },
    {
      id: "monotonic",
      title: "The dashboard goes back in time",
      description:
        "A dashboard refreshes against fast (kp 5.2), then against slow, which is still at LSN 1.",
      systemState:
        "REGRESSED: the second refresh shows kp 4.3. Each read was 'eventually consistent'.",
      metrics: { refreshes: 2, newer_then_older: 1 },
      explanation:
        "Eventual consistency promises convergence, not monotonic reads.",
    },
    {
      id: "barrier",
      title: "A session position and a bound",
      description:
        "The dashboard's session remembers LSN 4 and asks slow for LSN 4 or newer, waiting at most 100 ms, then falls back to the primary.",
      systemState:
        "CONSISTENT: slow can't catch up in time; the primary answers kp 5.2 at the deadline.",
      metrics: { wait_ms: 100, fallbacks: 1, newer_then_older: 0 },
      explanation:
        "Compare positions, not clocks, and decide the fallback before you need it. A fixed 5-second primary window would have failed once lag passed 5 seconds.",
    },
  ],
});
