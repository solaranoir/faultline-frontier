import { SimulationSchema } from "../../schemas/simulation";

/** Recovery Is the Normal Path: Sagas and Compensating Transactions (issue 337 keeps this module's IDs). */
export const sagasAndClockSkewSimulation = SimulationSchema.parse({
  id: "sim-sagas-and-clock-skew-01",
  title: "The Order That Half Happened",
  description:
    "Follow order 7731 through inventory, payment and shipping: a declined shipment, a lost reply, a refund that keeps failing, and a coordinator crash.",
  category: "reliability",
  initialState:
    "Inventory, Payments and Shipping each own their database. An orchestrator runs the order saga, records each completed step in a durable store, and calls every service with a stable operation ID.",
  learningObjective:
    "See why multi-service workflows need compensation, how uncertain outcomes differ from failures, and how durable state makes recovery safe.",
  steps: [
    {
      id: "forward",
      title: "Forward steps succeed",
      description:
        "Inventory reserves one antenna kit (7731:reserve). Payments charges $129 (7731:charge). Each commits its own local transaction, and the orchestrator records each step after it returns.",
      systemState:
        "IN PROGRESS: reserved = 1, charged = $129; two steps recorded.",
      metrics: { steps_recorded: 2, reserved: 1, charged_usd: 129 },
      explanation:
        "Each service is atomic on its own. Nothing makes the three atomic together.",
    },
    {
      id: "declined",
      title: "Shipping declines",
      description:
        "Shipping refuses the address: a definite failure. The orchestrator refunds the charge, then releases the stock, newest first.",
      systemState:
        "COMPENSATED: refunded $129, released 1; the statement shows a charge and a refund.",
      metrics: { compensations: 2, net_charged_usd: 0, statement_entries: 2 },
      explanation:
        "A compensation is a new business action. The balance is restored; the history is not erased.",
    },
    {
      id: "lost-reply",
      title: "A lost reply",
      description:
        "On order 7732, the charge request times out. The money may or may not have moved.",
      systemState:
        "UNCERTAIN: nothing compensated. The orchestrator retries 7732:charge, and Payments returns the original success.",
      metrics: { charge_attempts: 2, charges_applied: 1, refunds: 0 },
      explanation:
        "A failed call is not a failed operation. The stable ID makes the retry safe.",
    },
    {
      id: "stuck",
      title: "The refund fails too",
      description:
        "On order 7733, shipping declines, and the refund times out three times.",
      systemState:
        "STUCK: the saga stops, records the refund and the release still to run, and alerts. It doesn't release the stock out of order.",
      metrics: { refund_attempts: 3, pending_compensations: 2, alerts: 1 },
      explanation:
        "Compensation can fail. Retry with a bound, then hand over to reconciliation or a person, from the durable record.",
    },
    {
      id: "crash",
      title: "The coordinator crashes",
      description:
        "On order 7734, the orchestrator crashes just after Payments applied the charge, before the step was recorded. It restarts with only the store.",
      systemState:
        "RECOVERED: reserve is skipped (recorded); charge is called again with 7734:charge and applied once; shipping runs.",
      metrics: { steps_repeated: 1, effects_repeated: 0, status_completed: 1 },
      explanation:
        "Write each step after its call. A crash in between repeats one idempotent call, never an effect.",
    },
  ],
});
