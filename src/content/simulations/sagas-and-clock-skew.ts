import { SimulationSchema } from "../../schemas/simulation";

export const sagasAndClockSkewSimulation = SimulationSchema.parse({
  id: "sim-sagas-and-clock-skew-01",
  title: "The Order That Half Happened",
  description:
    "Follow order 7731 through inventory, payment, and shipping when the last step fails, the failure is redelivered, and the logs disagree about time.",
  category: "reliability",
  initialState:
    "Inventory, Payments, and Shipping each own their database. An orchestrator runs the order saga and records each completed step.",
  learningObjective:
    "See why multi-service workflows need compensation, idempotent recovery, and causal ordering instead of one big transaction.",
  steps: [
    {
      id: "forward",
      title: "Forward steps succeed",
      description:
        "Inventory reserves one antenna kit. Payments charges $129. Each service commits its own local transaction.",
      systemState:
        "IN PROGRESS: reserved = 1, charged = $129; the orchestrator has recorded two completed steps.",
      metrics: { completed_steps: 2, reserved: 1, charged_usd: 129 },
      explanation:
        "Each step is atomic on its own. Nothing makes the three of them atomic together.",
    },
    {
      id: "shipping-fails",
      title: "Shipping rejects the address",
      description:
        "Shipping raises AddressRejected. There is no transaction spanning the other two services to roll back.",
      systemState:
        "INCONSISTENT: the customer is charged and stock is held for an order that cannot ship.",
      metrics: { completed_steps: 2, failed_step: 3, charged_usd: 129 },
      explanation:
        "Exception handling alone would leave the workflow here. The saga needs explicit recovery logic.",
    },
    {
      id: "compensate",
      title: "Compensate in reverse",
      description:
        "The orchestrator refunds the payment, then releases the reservation, recording each compensation as it completes.",
      systemState:
        "COMPENSATED: refund issued and stock released; the statement shows both the $129 charge and the $129 refund.",
      metrics: { refunds: 1, released: 1, net_charged_usd: 0 },
      explanation:
        "Compensation is not reversal: the original charge still happened. The order reaches a documented terminal state.",
    },
    {
      id: "redelivered",
      title: "The failure event is delivered again",
      description:
        "The message carrying AddressRejected is redelivered after a broker restart, and the orchestrator runs compensation a second time.",
      systemState:
        "SAFE: refund(7731) and release(7731) see the order already handled and do nothing.",
      metrics: { compensation_runs: 2, refunds: 1, released: 1 },
      explanation:
        "Recovery runs under the same at-least-once conditions as everything else, so compensations must be idempotent.",
    },
    {
      id: "skew",
      title: "The logs say the reply came first",
      description:
        "During the incident review, the orchestrator logged its call to Shipping at 10:00:00.150 and Shipping logged the rejection at 10:00:00.100. Shipping's clock runs 70 ms behind.",
      systemState:
        "EXPLAINED: the Lamport counters (request 4, rejection 5) give the true causal order.",
      metrics: { skew_ms: 70, request_lamport: 4, response_lamport: 5 },
      explanation:
        "Wall clocks say roughly when; logical clocks or sequence numbers say what caused what.",
    },
  ],
});
