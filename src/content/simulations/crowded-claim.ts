import { SimulationSchema } from "../../schemas/simulation";

/** The Crowded Claim: Hot Partitions, Workload Skew, and Key Salting (issue 343). */
export const crowdedClaimSimulation = SimulationSchema.parse({
  id: "sim-crowded-claim",
  title: "Everything Passed, Nothing Scaled",
  description:
    "One transmitter produces 40% of the Radio Atlas's observations. Add workers, add partitions, salt the key, and watch what the hot partition does to drain time, reads and ordering.",
  category: "messaging",
  initialState:
    "100,000 observations from a seeded workload, 8 partitions by callsign, 1,000 events per second per worker in the analytical model.",
  learningObjective:
    "See why one key sets a ceiling no number of workers can lift, what salting fixes, and what it costs.",
  steps: [
    {
      id: "hot",
      title: "One transmitter, 48% of traffic",
      description:
        "KK7QEA sends 40,260 of 100,000 events; its partition also holds other callsigns.",
      systemState:
        "One partition holds 47,985 events. With eight workers the model drains it in 47.985 s, while the others finish in under 9 s.",
      metrics: { partitions: 8, hot_partition_events: 47985, drain_seconds: 47.985 },
      explanation:
        "Hashing spread the keys evenly. It can't spread one key's traffic.",
    },
    {
      id: "more-workers",
      title: "Doubling the workers",
      description:
        "Workers go from 8 to 16.",
      systemState:
        "Drain time stays at 47.985 s. Eight workers have no partition to consume.",
      metrics: { workers: 16, idle_workers: 8, drain_seconds: 47.985 },
      explanation:
        "One worker per partition: workers beyond the partition count sit idle, and the hot partition sets the floor.",
    },
    {
      id: "more-partitions",
      title: "Doubling the partitions",
      description:
        "The topic is rebuilt with 16 partitions and 16 workers.",
      systemState:
        "Drain time falls only to 43.787 s: KK7QEA's 40,260 events still share one partition.",
      metrics: { partitions: 16, workers: 16, drain_seconds: 43.787 },
      explanation:
        "More partitions spread more keys. They still can't split one.",
    },
    {
      id: "salt",
      title: "Salting the hot key by event",
      description:
        "KK7QEA is split into 8 salted keys, the salt chosen from each event's ID.",
      systemState:
        "Drain time falls to 28.449 s, not 12.5 s: the 8 salted keys land on only 4 partitions.",
      metrics: { salts: 8, distinct_partitions: 4, drain_seconds: 28.449 },
      explanation:
        "Salt collisions limit the gain. Every reader now visits 8 keys, and KK7QEA's events no longer share one ordered log.",
    },
    {
      id: "retry",
      title: "A retried event",
      description:
        "An event is delivered twice. One team salts by arrival order, the other by event ID.",
      systemState:
        "By arrival order, the retry lands on a different salted key and deduplication misses it. By event ID, both deliveries land together.",
      metrics: { arrival_salt_duplicates: 1, event_salt_duplicates: 0 },
      explanation:
        "Routing must be a function of the event, or retries and replays scatter.",
    },
  ],
});
