import { SimulationSchema } from "../../schemas/simulation";

export const whatHappenedSimulation = SimulationSchema.parse({
  id: "sim-what-happened-vs-known-01",
  title: "Three Kinds of Done",
  description:
    "Follow one Radio Atlas observation from commit to broker to consumer to replica, and see what each component knows at each step.",
  category: "messaging",
  initialState:
    "A client POSTs observation-123. The service writes it and an outbox event to the primary in one transaction.",
  learningObjective:
    "Tell apart committed, delivered, applied, and visible, and see which mechanism closes each gap.",
  steps: [
    {
      id: "commit",
      title: "Committed",
      description:
        "The observation and its outbox event commit together. The client gets 201 Created and a consistency token for position 42.",
      systemState: "COMMITTED: the primary knows; the broker, consumer, and replica do not yet.",
      metrics: { primary_position: 42, outbox_unpublished: 1, replica_position: 40 },
      explanation: "The outbox guarantees the event exists if the observation does.",
    },
    {
      id: "crash",
      title: "Delivered, but nobody wrote it down",
      description:
        "The publisher sends the event, the broker acknowledges, and the publisher crashes before marking it published.",
      systemState: "UNCERTAIN: the broker has the event; the outbox still says unpublished.",
      metrics: { broker_copies: 1, outbox_unpublished: 1 },
      explanation: "This is the delivery gap: what happened and what the database knows now differ.",
    },
    {
      id: "redelivery",
      title: "Sent again",
      description:
        "The publisher restarts and sends the event again. The consumer receives observation-123 twice.",
      systemState: "DEDUPLICATED: the second delivery hits the processed_events key and changes nothing.",
      metrics: { deliveries: 2, effects_applied: 1 },
      explanation: "The marker and the effect commit together, so a duplicate is recognized and a crash is retried.",
    },
    {
      id: "read-own-write",
      title: "The client reads its own write",
      description:
        "The client GETs observation-123 with token 42. The replica has only applied position 40.",
      systemState: "ROUTED: the router sends this read to the primary, which returns the observation.",
      metrics: { token: 42, replica_position: 40, primary_reads: 1 },
      explanation: "Without the token, the replica would answer 404 for a record that exists.",
    },
    {
      id: "caught-up",
      title: "The replica catches up",
      description: "The replica applies position 42. The next token read goes to the replica.",
      systemState: "VISIBLE: every read path now agrees.",
      metrics: { replica_position: 42, primary_reads: 1, replica_reads: 1 },
      explanation: "Visibility on every replica is the last of the separate events, not part of the commit.",
    },
  ],
});
