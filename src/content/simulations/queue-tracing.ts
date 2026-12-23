import { SimulationSchema } from "../../schemas/simulation";

/** Follow the Freight: Trace Context Across Queues (issue 326). */
export const queueTracingSimulation = SimulationSchema.parse({
  id: "sim-queue-tracing",
  title: "Context in the Crate",
  description:
    "Follow a freight order from the API through the queue to the worker, as its trace breaks, is carried in the message, survives a redelivery and a batch, and is exported safely.",
  category: "messaging",
  initialState:
    "POST /orders records an order and publishes order.created to the freight queue. A worker in another process reserves stock. The trace backend shows a fast request and an unrelated worker trace.",
  learningObjective:
    "See what has to be written into a message for a trace to continue, and what a consumer must and must not take from its surroundings.",
  steps: [
    {
      id: "broken",
      title: "The trace stops at the dock",
      description:
        "The API publishes order.created without trace headers. The worker starts its own span.",
      systemState:
        "BROKEN: two traces, one for the 80 ms request and one for the worker, with no connection.",
      metrics: { traces_for_one_order: 2, request_ms: 80, order_total_hours: 4 },
      explanation:
        "Execution context does not cross a queue. Only what is written into the message does.",
    },
    {
      id: "inject",
      title: "Carry it in the message",
      description:
        "The publish span's context goes into the message headers as a traceparent. The message is serialized to JSON bytes; the worker extracts the header and starts its span as a child.",
      systemState:
        "CONNECTED: one trace from the request through the publish span to the worker.",
      metrics: { traces_for_one_order: 1, header_fields: 4, sampled_flag: 1 },
      explanation:
        "Testing through bytes proves the context survives serialization, which an in-memory queue never tests.",
    },
    {
      id: "ambient",
      title: "A message with no context",
      description:
        "An old producer sends a message without traceparent while the worker is inside its polling span.",
      systemState:
        "RISK: falling back to the current span would make the order a child of the polling loop's trace.",
      metrics: { parent_from_message: 0, new_traces_started: 1 },
      explanation:
        "Take the parent from the message only, start a new trace when there is none, and reset context in finally.",
    },
    {
      id: "batch",
      title: "A batch of three",
      description:
        "The worker switches to batches. One batch holds messages from two different requests' traces, and one message is a redelivery.",
      systemState:
        "LINKED: one batch span, no parent, three links by trace id and span id.",
      metrics: { links: 3, distinct_traces: 2, deliveries_of_one_message: 2 },
      explanation:
        "Links identify each producer span. Redelivery makes a second process span in the same trace; deduplicate by message id.",
    },
    {
      id: "export",
      title: "What leaves the process",
      description:
        "A span carries the order id, the customer's email in a nested dict, and an exception message quoting a card number.",
      systemState:
        "FILTERED: only approved, flat attributes are exported: the order id and the exception's type.",
      metrics: { attributes_recorded: 4, attributes_exported: 2, personal_data_exported: 0 },
      explanation:
        "An approved-attribute policy fails closed. A denylist lets every new, renamed or nested field through.",
    },
  ],
});
