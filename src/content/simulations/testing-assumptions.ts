import { SimulationSchema } from "../../schemas/simulation";

export const testingAssumptionsSimulation = SimulationSchema.parse({
  id: "sim-testing-assumptions-01",
  title: "Everything Passed, Nothing Scaled",
  description:
    "Watch three hidden assumptions fail: even load across partitions, compatible schemas during a rollout, and a test suite that catches boundary bugs.",
  category: "reliability",
  initialState:
    "Radio Atlas ingests 100,000 observations through 8 partitions keyed by callsign. Every unit test passes.",
  learningObjective:
    "Learn to test the assumptions an architecture depends on, not only the functions it contains.",
  steps: [
    {
      id: "hot",
      title: "One transmitter, 48% of traffic",
      description:
        "KK7QEA starts a contest and sends 40% of all observations. Its partition ends up with about 48,000 events.",
      systemState:
        "BOTTLENECK: one partition lags while the others are idle; drain time is about 48 s.",
      metrics: { partitions: 8, hot_partition_events: 47985, drain_seconds: 48 },
      explanation:
        "Hashing spreads keys, not traffic. Every KK7QEA event shares one key and therefore one partition.",
    },
    {
      id: "more-workers",
      title: "Doubling the workers",
      description:
        "The team scales consumers from 8 to 16.",
      systemState:
        "NO CHANGE: drain time stays at about 48 s; 8 of the 16 workers own no partition.",
      metrics: { workers: 16, drain_seconds: 48 },
      explanation:
        "A partition is consumed by one worker, so the hot partition sets the floor.",
    },
    {
      id: "salt",
      title: "Salting the hot key",
      description:
        "KK7QEA events are keyed as KK7QEA#0 through KK7QEA#7 and spread across partitions.",
      systemState:
        "IMPROVED: drain time falls to about 28 s; per-callsign ordering is no longer guaranteed.",
      metrics: { workers: 8, drain_seconds: 28 },
      explanation:
        "Changing the key fixes the bottleneck at the cost of ordering, a trade-off to make explicitly.",
    },
    {
      id: "migration",
      title: "Rolling deploy during a column rename",
      description:
        "signal_strength_db has been added. Old pods still write only signal_db; new pods write both and read COALESCE(signal_strength_db, signal_db).",
      systemState:
        "COMPATIBLE: rows written by either version read back correctly in both; the backfill updates 2 rows, then 0 on a rerun.",
      metrics: { app_versions_live: 2, cross_version_reads_ok: 6, backfilled: 2, backfill_rerun: 0 },
      explanation:
        "Expand-contract keeps every intermediate schema valid for every version that can be running.",
    },
    {
      id: "mutant",
      title: "A mutant survives",
      description:
        "A mutation tool changes frequency > 0 to frequency >= 0. The suite tests 14.074 and -1.0, both still correct.",
      systemState:
        "SURVIVED, then KILLED: adding a test for 0 makes the mutant fail.",
      metrics: { line_coverage_pct: 100, mutants: 1, survived_before: 1, survived_after: 0 },
      explanation:
        "Coverage said the line ran. Mutation testing showed that no assertion depended on the boundary.",
    },
  ],
});
