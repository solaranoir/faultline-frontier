import { SimulationSchema } from "../../schemas/simulation";

export const twoVersionSimulation = SimulationSchema.parse({
  id: "sim-two-version-frontier-01",
  title: "The Rolling Upgrade Trap",
  description:
    "Roll a rename of name to display_name, and a new event field, across a fleet in different orders, and see which steps keep every running version working.",
  category: "database",
  initialState:
    "Ten instances run v1, which reads and writes the name column and consumes account events with id and name. v2 renames the field to display_name and adds region. Instances are replaced two at a time.",
  learningObjective:
    "See why schema changes are split into expand, backfill, switch, and contract steps, why consumers upgrade before producers, and why a rollback must tolerate new data.",
  steps: [
    {
      id: "drop-early",
      title: "Rename in one step",
      description: "The migration renames the column while v2 rolls out. Eight instances still run v1.",
      systemState: "BROKEN: v1 instances fail with no such column: name.",
      metrics: { v1_instances: 8, v2_instances: 2, failing_instances: 8 },
      explanation: "The schema changed for every version at once, but the code changed two instances at a time.",
    },
    {
      id: "expand",
      title: "Expand, then dual-write",
      description: "display_name is added alongside name. v2 writes both and reads display_name, falling back to name.",
      systemState: "HEALTHY: v1 and v2 both read every row.",
      metrics: { v1_instances: 5, v2_instances: 5, failing_instances: 0, rows_missing_display_name: 1200 },
      explanation: "Each version only uses columns that exist for the whole transition.",
    },
    {
      id: "producer-first",
      title: "The producer upgrades first",
      description: "The upgraded producer emits v2 events with display_name and region, and no name. Old consumers read event[\"name\"].",
      systemState: "BROKEN: old consumers reject every new event.",
      metrics: { v2_events: 300, consumer_errors: 300 },
      explanation: "Upgrade consumers first, or keep sending the old field until they have.",
    },
    {
      id: "canary",
      title: "Canary and rollback",
      description: "A canary writes a new on_hold status for 5% of traffic, errors rise, and it is rolled back.",
      systemState: "SURVIVED: v1 maps unknown statuses instead of crashing; on_hold rows and messages remain.",
      metrics: { canary_traffic_pct: 5, rows_written_by_canary: 5, v1_read_errors: 0 },
      explanation: "Rolling back code leaves the data behind. The old reader had to tolerate it first.",
    },
    {
      id: "contract",
      title: "Backfill, switch, contract",
      description: "Old rows are backfilled, v3 reads only display_name, and the name column is dropped once no v1 or v2 remains.",
      systemState: "DONE: one column, one event shape, no failed requests.",
      metrics: { rows_missing_display_name: 0, v1_instances: 0, v2_instances: 0, v3_instances: 10 },
      explanation: "Five deploys instead of one, each safe for everything running at the time.",
    },
  ],
});
