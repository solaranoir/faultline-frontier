import { SimulationSchema } from "../../schemas/simulation";

export const duplicateWritesSimulation = SimulationSchema.parse({
  id: "sim-duplicate-writes",
  title: "The Phantom POST",
  description:
    "A committed write loses its response. Follow the retry through an idempotent endpoint.",
  category: "database",
  initialState: "observations=0 rows; UNIQUE(idempotency_key)",
  learningObjective:
    "Show how an atomic uniqueness constraint turns an ambiguous retry into a safe duplicate.",
  steps: [
    {
      id: "post-commits",
      title: "POST request-abc commits",
      description: "The server inserts the observation and commits the transaction.",
      systemState: "observations=1 row (request-abc)",
      metrics: { requests: 1, rowsInserted: 1, duplicatesDetected: 0 },
      explanation: "From the database's point of view, the work is done.",
    },
    {
      id: "response-lost",
      title: "Response is lost",
      description: "The network drops the 201 response. The client sees a timeout.",
      systemState: "client=timeout; server=committed",
      metrics: { requests: 1, rowsInserted: 1, duplicatesDetected: 0 },
      explanation:
        "The client cannot distinguish this from a request that never arrived.",
    },
    {
      id: "retry",
      title: "Client retries with the same key",
      description: "The retry carries idempotency key request-abc again.",
      systemState: "INSERT ... ON CONFLICT (idempotency_key) DO NOTHING",
      metrics: { requests: 2, rowsInserted: 1, duplicatesDetected: 0 },
      explanation:
        "Reusing the same key is what lets the server recognize the repeat.",
    },
    {
      id: "conflict",
      title: "Uniqueness conflict detected",
      description: "The INSERT affects zero rows; RETURNING yields nothing.",
      systemState: "observations=1 row; duplicate=request-abc",
      metrics: { requests: 2, rowsInserted: 1, duplicatesDetected: 1 },
      explanation:
        "The database enforced uniqueness atomically, so no check-then-insert race was possible.",
    },
    {
      id: "replay",
      title: "Original outcome returned",
      description: "The server reads the original row for request-abc, finds the same request fingerprint, and returns the original 201 with the same observation ID.",
      systemState: "client=201 (replayed); observations=1 row",
      metrics: { requests: 2, rowsInserted: 1, duplicatesDetected: 1 },
      explanation:
        "The client gets the same answer as the first attempt, and the business effect happened exactly once. A different request under the same key would have been rejected with a 422 instead.",
    },
  ],
});
