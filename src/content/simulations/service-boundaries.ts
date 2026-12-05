import { SimulationSchema } from "../../schemas/simulation";

export const serviceBoundariesSimulation = SimulationSchema.parse({
  id: "sim-service-boundaries-01",
  title: "Two Clerks, One Ledger",
  description:
    "Follow competing corrections to the same observation, a slow request through three services, and a provider that changes its response.",
  category: "database",
  initialState:
    "Observation 42 has signal_db = -15 at version 3. Two operators open it at the same time to correct it.",
  learningObjective:
    "See how version checks, traces, and contract tests catch problems that per-function tests miss.",
  steps: [
    {
      id: "lost-update",
      title: "Incident 1: Last write wins",
      description:
        "Operator A saves -12. Operator B, still looking at the old value, saves -14 a moment later with a plain UPDATE ... WHERE id = 42.",
      systemState:
        "BROKEN: stored value -14; Operator A's correction was silently overwritten.",
      metrics: { writes: 2, corrections_kept: 1 },
      explanation:
        "Both writes succeeded, which is the problem: nothing noticed that B was working from stale data.",
    },
    {
      id: "version-check",
      title: "Repair: Write only if still at version 3",
      description:
        "Both operators send expected_version = 3. A's UPDATE matches one row and bumps the version to 4; B's matches zero rows.",
      systemState:
        "FIXED: A gets 200 (version 4); B gets 409 Conflict and re-reads -12 before deciding.",
      metrics: { rows_updated_a: 1, rows_updated_b: 0, status_b: 409 },
      explanation:
        "The version check and the write are one atomic statement, so exactly one stale writer wins and the other is told.",
    },
    {
      id: "trace",
      title: "Incident 2: POST /predict is slow",
      description:
        "Logs show the request took 115 ms in total. The trace breaks it into spans: gateway 12 ms, propagation service 85 ms (of which the Solar Data API is 60 ms), PostgreSQL 18 ms.",
      systemState:
        "DIAGNOSED: the Solar Data API call accounts for most of the propagation service's time.",
      metrics: { gateway_ms: 12, propagation_ms: 85, solar_api_ms: 60, postgres_ms: 18 },
      explanation:
        "Correlation IDs would have found the log lines; only the trace's parent and child spans show where the time went.",
    },
    {
      id: "contract",
      title: "Incident 3: kp_index becomes kp",
      description:
        "The solar data provider ships a release that renames kp_index to kp. The consumer's contract test validates the provider's sandbox response against its Pydantic model.",
      systemState:
        "CAUGHT IN CI: ValidationError for the missing kp_index; nothing reached production.",
      metrics: { contract_failures: 1, production_incidents: 0 },
      explanation:
        "Contract tests check the interface each side relies on, without spinning up every service.",
    },
  ],
});
