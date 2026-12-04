import { SimulationSchema } from "../../schemas/simulation";

export const poisonMessagesAndSheddingSimulation = SimulationSchema.parse({
  id: "sim-poison-messages-and-shedding-01",
  title: "The Message That Wouldn't Die",
  description:
    "Follow an ingestion pipeline through a consumer crash, a poison message, a database blip, and a traffic surge.",
  category: "messaging",
  initialState:
    "Three consumers share six partitions of PSK Reporter observations. Each observation carries a unique observation_id.",
  learningObjective:
    "See how offset commits, failure classification, bounded retries, and admission limits give every message a controlled outcome.",
  steps: [
    {
      id: "crash",
      title: "Consumer crash before the offset commit",
      description:
        "Consumer 3 writes obs-2 to the database and is killed before committing offset 3. Its two partitions move to consumers 1 and 2.",
      systemState:
        "REPLAY: consumer 1 resumes at offset 2 and processes obs-2 again; ON CONFLICT DO NOTHING keeps a single row.",
      metrics: { consumers: 2, partitions: 6, reprocessed: 1, duplicate_rows: 0 },
      explanation:
        "Rebalancing turns at-most-once processing into at-least-once. A unique ID makes the replay harmless.",
    },
    {
      id: "poison-retry",
      title: "A poison message, retried forever",
      description:
        "An observation arrives with frequency_mhz = \"not-a-number\". The naive consumer treats every error as retryable.",
      systemState:
        "BLOCKED: the partition is stuck on one message; 1,200 valid observations are waiting behind it.",
      metrics: { attempts: 50, partition_lag: 1200 },
      explanation:
        "No number of retries will make the payload valid.",
    },
    {
      id: "quarantine",
      title: "Classify and quarantine",
      description:
        "ValidationError is classified as permanent. The message is written to the quarantine table with its payload and errors, then acknowledged.",
      systemState:
        "FLOWING: the poison message is preserved for review; the 1,200 valid observations drain.",
      metrics: { attempts: 1, quarantined: 1, partition_lag: 0 },
      explanation:
        "Acknowledge only after the quarantine write succeeds, so a crash in between redelivers instead of losing it.",
    },
    {
      id: "transient",
      title: "The database blinks",
      description:
        "Two bulk inserts fail with a connection error; the third attempt succeeds.",
      systemState:
        "RECOVERED: the batch is stored after 2 retries; no message was quarantined.",
      metrics: { attempts: 3, retry_limit: 3, quarantined: 0 },
      explanation:
        "Transient failures deserve bounded retries. Unbounded ones hide outages and pile up work.",
    },
    {
      id: "shed",
      title: "200 requests, limit 100",
      description:
        "A burst of 200 concurrent requests hits the query API, which admits at most 100 at a time.",
      systemState:
        "PROTECTED: 100 complete with 200 OK, 100 get an immediate 503 with Retry-After, and active requests peak at 100.",
      metrics: { requests: 200, accepted: 100, shed: 100, peak_active: 100 },
      explanation:
        "Rejecting quickly keeps latency acceptable for admitted work, instead of making every request slow.",
    },
  ],
});
