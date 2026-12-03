import { SimulationSchema } from "../../schemas/simulation";
export const failureRecoverySimulation = SimulationSchema.parse({
  id: "sim-failure-recovery-01",
  title: "Failure Injection: Four Incidents",
  description: "Advance through deterministic failure traces and compare broken behavior with the repair.",
  category: "reliability",
  initialState: "API healthy; inventory 10; broker event evt-42 pending; database healthy",
  learningObjective: "Identify failure causes, incorrect state, and recovery strategies.",
  steps: [
    { id: "race", title: "Incident 1: Lost inventory update", description: "Requests A and B both read 10; each writes 9 after purchasing one item.", systemState: "BROKEN: inventory=9; FIX: atomic decrement yields inventory=8", metrics: { expected_inventory: 8, unsafe_inventory: 9 }, explanation: "Concurrent read-modify-write can lose an update. Assert the final inventory after simultaneous requests." },
    { id: "retry", title: "Incident 2: Transient API outage", description: "Attempts receive 503, 503, then 200; delays are 100 ms and 200 ms before the successful third attempt.", systemState: "RECOVERED: 3 attempts; bounded exponential backoff", metrics: { attempts: 3, transient_failures: 2, recovered: 1 }, explanation: "Mock responses and sleep to verify retry counts and backoff; use jitter in real deployments." },
    { id: "duplicate", title: "Incident 3: Redelivered message", description: "Worker commits evt-42 but crashes before ACK; the broker redelivers the same event.", systemState: "BROKEN: duplicate effect; FIX: atomic idempotency check and commit", metrics: { deliveries: 2, expected_effects: 1 }, explanation: "Persist the idempotency key and the business update atomically to prevent duplicate effects." },
    { id: "taskgroup", title: "Incident 4: Concurrent health-check failure", description: "API succeeds, database raises ConnectionError, and TaskGroup cancels unfinished siblings.", systemState: "DEGRADED: dependency failure reported; unfinished checks cancelled", metrics: { dependency_failures: 1, expected_cancellations: 1 }, explanation: "Handle ExceptionGroup and cancellation deliberately. Do not treat cancelled checks as healthy." },
  ],
});
