import { SimulationSchema } from "../../schemas/simulation";

/** Issue 338: the lab's simulation, one correction endpoint end to end. Same id as before. */
export const serviceBoundariesSimulation = SimulationSchema.parse({
  id: "sim-service-boundaries-01",
  title: "The Correction Desk",
  description:
    "Send corrections through PATCH /observations/42 and watch each outcome: a success, a stale clerk, an invalid request, a missing record, a locked database, and six clerks at once.",
  category: "database",
  initialState:
    "Observation 42 has signal_db = -15 at version 3. Clerks send corrections with the version they read and an X-Request-ID.",
  learningObjective:
    "See how one endpoint validates, writes conditionally, reports each outcome with a status the client can act on, and leaves a correlated record of what happened.",
  steps: [
    {
      id: "success",
      title: "Request 1: A clean correction",
      description:
        "Clerk A sends signal_db -12 with expected_version 3 and request ID a-17. Validation passes, the conditional UPDATE matches one row, and the transaction commits.",
      systemState: "200: stored -12 at version 4; event observation.corrected (request a-17, version 4).",
      metrics: { status: 200, version: 4, events: 1 },
      explanation:
        "The success event is logged after the commit, so it only ever describes a write that happened.",
    },
    {
      id: "stale",
      title: "Request 2: The second clerk",
      description:
        "Clerk B, who opened the record before A saved, sends signal_db -14 with expected_version 3. The UPDATE matches zero rows; the follow-up SELECT finds version 4.",
      systemState:
        "409 with current_version 4; stored value still -12; event observation.conflict (expected 3, current 4).",
      metrics: { status: 409, rows_updated: 0, version: 4 },
      explanation:
        "The stale write changed nothing, and B is told exactly what to re-read. The conflict event lets an investigator reconstruct the collision.",
    },
    {
      id: "invalid",
      title: "Request 3: An impossible reading",
      description:
        "A script sends signal_db 60 and expected_version true. Validation rejects both before any database work.",
      systemState: "422 listing expected_version and signal_db; nothing written; no mutation event.",
      metrics: { status: 422, invalid_fields: 2, rows_updated: 0 },
      explanation:
        "Validate at the boundary, list every bad field, and never let unvalidated data reach the write. A bool is not a version.",
    },
    {
      id: "missing",
      title: "Request 4: A deleted observation",
      description:
        "Clerk C corrects observation 77, deleted yesterday as a duplicate. The UPDATE matches zero rows and the SELECT finds nothing.",
      systemState: "404 Not Found; nothing to re-read.",
      metrics: { status: 404, rows_updated: 0 },
      explanation: "Missing and stale both update zero rows; telling them apart tells the client whether re-reading can help.",
    },
    {
      id: "locked",
      title: "Request 5: The import holds the lock",
      description:
        "A bulk import holds the write lock. Clerk D's correction waits its 5-second timeout and gets sqlite3.OperationalError: database is locked.",
      systemState:
        "503 with no database message; transaction rolled back; event observation.failed (OperationalError).",
      metrics: { status: 503, wait_s: 5, internal_details_exposed: 0 },
      explanation:
        "The version condition never ran, so this is not a conflict. Report a temporary failure and keep the details in the logs.",
    },
    {
      id: "concurrent",
      title: "Proof: Six clerks at once",
      description:
        "Six requests, each on its own connection, correct version 4 at the same instant. The database applies the conditional UPDATEs one at a time.",
      systemState: "One 200 (version 5), five 409s with current_version 5; the stored value is the winner's.",
      metrics: { requests: 6, successes: 1, conflicts: 5, version: 5 },
      explanation:
        "Concurrent persistence is proven with real connections to a real database, not with sequential calls or an in-memory dict.",
    },
  ],
});
