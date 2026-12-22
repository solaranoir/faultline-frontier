import { SimulationSchema } from "../../schemas/simulation";

/** Atomicity Has Boundaries: Database Isolation and Business Invariants (issue 329). */
export const isolationAndInvariantsSimulation = SimulationSchema.parse({
  id: "sim-isolation-and-invariants",
  title: "One Strongbox, Two Clerks",
  description:
    "Follow two $80 drafts against a $100 strongbox, and an end-of-day report, through a lost update, an inconsistent read and their fixes.",
  category: "database",
  initialState:
    "The assay office's account 1 holds $100. Two clerks receive $80 drafts at the same moment; a report will count and total the payouts at closing.",
  learningObjective:
    "Tell a write anomaly from a read anomaly, and see which fix and which measurement belongs to each.",
  steps: [
    {
      id: "both-read",
      title: "Both clerks read $100",
      description:
        "Clerk A and clerk B each run SELECT balance and see 100. Each checks 100 >= 80 in Python.",
      systemState:
        "Both checks pass. Nothing has been written yet.",
      metrics: { balance: 100, paid_out: 0, checks_passed: 2 },
      explanation:
        "Each check is correct for the value it read. The trouble is that the value is about to change.",
    },
    {
      id: "lost-update",
      title: "Incident: both write $20",
      description:
        "A writes balance = 20 and records an $80 payout, then B does the same.",
      systemState:
        "BROKEN: the balance says $20, the payouts table says $160 left a box that held $100.",
      metrics: { balance: 20, paid_out: 160, invariant_gap: 80 },
      explanation:
        "Every statement succeeded. Only the invariant, paid out plus balance equals deposits, shows the lost update.",
    },
    {
      id: "conditional-update",
      title: "Repair: check inside the UPDATE",
      description:
        "Both clerks now run UPDATE ... SET balance = balance - 80 WHERE id = 1 AND balance >= 80, and insert the payout only if one row changed.",
      systemState:
        "CORRECT: A's update matches; B's finds a balance of 20 and changes no row, so B's draft is refused.",
      metrics: { balance: 20, paid_out: 80, invariant_gap: 0 },
      explanation:
        "The database evaluates the condition and applies the change as one step. The decision no longer depends on an earlier read.",
    },
    {
      id: "mixed-report",
      title: "Incident: the report mixes two moments",
      description:
        "At closing the report runs SELECT count(*) and then SELECT sum(amount). A clerk records a $5 payout between the two.",
      systemState:
        "BROKEN: the report shows 1 payout totalling $85, a state that never existed.",
      metrics: { payouts_counted: 1, total_reported: 85 },
      explanation:
        "This is a read anomaly, not a lost update. Without a transaction, each SELECT sees the table as it is at that moment.",
    },
    {
      id: "snapshot-report",
      title: "Repair: one read transaction",
      description:
        "The report runs BEGIN, both SELECTs, then ends the transaction. In WAL mode SQLite gives it one snapshot for its duration.",
      systemState:
        "CONSISTENT: 1 payout totalling $80; the $5 payout appears in the next report.",
      metrics: { payouts_counted: 1, total_reported: 80 },
      explanation:
        "One statement, or one read transaction, makes related reads describe the same moment.",
    },
  ],
});
