import { SimulationSchema } from "../../schemas/simulation";

/** Rebuilding the Bridge: Expand-Contract Migrations and Rolling Deployment Compatibility (issue 343). */
export const rebuildingTheBridgeSimulation = SimulationSchema.parse({
  id: "sim-rebuilding-the-bridge",
  title: "Rolling Deploy During a Column Rename",
  description:
    "Rename signal_db to signal_strength_db while old and new pods share the table. Watch a legacy update invalidate a backfill, a gate refuse a step, and a rollback that is no longer possible.",
  category: "database",
  initialState:
    "Two observations in signal_db; v1 pods running.",
  learningObjective:
    "Follow the authoritative column through each phase, and see why gates and reconciliation, not successful DDL, make the migration safe.",
  steps: [
    {
      id: "expand",
      title: "Expand",
      description:
        "signal_strength_db is added and v2 pods, which write both columns and read the old one, roll out beside v1.",
      systemState:
        "Both versions work: the old column is still authoritative.",
      metrics: { app_versions_live: 2, authoritative_old: 1 },
      explanation:
        "Expansion is safe because nothing reads the new column yet.",
    },
    {
      id: "stale",
      title: "A backfill, then a legacy update",
      description:
        "A NULL-only backfill copies both rows. A v1 pod then updates row 1's signal_db to -20.0.",
      systemState:
        "The new column still says -12.5 for row 1, and the backfill finds nothing to do.",
      metrics: { backfilled: 2, backfill_rerun: 0, mismatched_rows: 1 },
      explanation:
        "A backfill that looks only for NULLs can't see rows a legacy writer changed afterwards.",
    },
    {
      id: "gate",
      title: "The read-cutover gate",
      description:
        "v1 is retired, a comparing backfill runs, and the gate checks the columns.",
      systemState:
        "One row is repaired; mismatches drop to zero and v3 starts reading the new column.",
      metrics: { repaired: 1, mismatched_rows: 0, app_versions_live: 2 },
      explanation:
        "Reconcile after the last legacy writer is gone, and gate the read switch on zero mismatches.",
    },
    {
      id: "write-cutover",
      title: "New-only writes",
      description:
        "v2 is retired and v4, which writes only signal_strength_db, rolls out.",
      systemState:
        "signal_db stops changing; a rollback to v2 would now read stale values unless the new column is copied back.",
      metrics: { app_versions_live: 2, rollback_needs_copy: 1 },
      explanation:
        "Each step narrows the rollbacks that are cheap.",
    },
    {
      id: "contract",
      title: "Contract",
      description:
        "v3 is retired and signal_db is dropped.",
      systemState:
        "Only v4 can run. There is no schema left to roll back to; recovery would mean restoring a backup.",
      metrics: { app_versions_live: 1, rollback_possible: 0 },
      explanation:
        "Drop the old column last, after the new version has been stable long enough that you won't need it.",
    },
  ],
});
