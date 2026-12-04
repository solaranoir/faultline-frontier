import { SimulationSchema } from "../../schemas/simulation";

export const phantomCommitSimulation = SimulationSchema.parse({
  id: "sim-phantom-commit-01",
  title: "The Phantom Commit",
  description:
    "Follow one order through a lost response, a retry, a reused key, and a failure before commit, and see what the database holds after each.",
  category: "network",
  initialState:
    "A customer's app sends POST /orders for one antenna kit with Idempotency-Key k-7. The store keeps orders, idempotency keys, and outbox events in one SQLite database.",
  learningObjective:
    "See that a timeout says nothing about whether the order exists, and how an idempotency key with a fingerprint, committed with the order, makes retrying safe.",
  steps: [
    {
      id: "lost",
      title: "The order commits; the response is lost",
      description: "The order, the key, and the outbox event commit together. The reply is dropped on the way back, and the app times out.",
      systemState: "AMBIGUOUS: the client saw a timeout; the database holds one order.",
      metrics: { orders: 1, keys: 1, outbox_events: 1, client_saw: 0 },
      explanation: "Only the server knows the outcome. The client must ask again, safely.",
    },
    {
      id: "retry",
      title: "The app retries with k-7",
      description: "The server finds k-7, compares the request fingerprint, and returns the original order.",
      systemState: "REPLAYED: same order ID, status 200, nothing new written.",
      metrics: { orders: 1, keys: 1, outbox_events: 1, client_saw: 1 },
      explanation: "A retry with the same key is a question about the first attempt, not a new order.",
    },
    {
      id: "no-key",
      title: "Replay without a key",
      description: "The same lost response, but the app sends no idempotency key, so its retry looks like a brand-new order.",
      systemState: "DUPLICATED: two orders, two events, two kits shipped.",
      metrics: { orders: 2, keys: 0, outbox_events: 2, client_saw: 1 },
      explanation: "Without a key, the server cannot tell a retry from a second purchase.",
    },
    {
      id: "reused",
      title: "k-7 is reused for five kits",
      description: "A bug in the app sends k-7 again with quantity 5. The fingerprint does not match the stored one.",
      systemState: "REJECTED: 409 Conflict; the original order is unchanged.",
      metrics: { orders: 1, keys: 1, outbox_events: 1, rejected: 1 },
      explanation: "Replaying the one-kit order for a five-kit request would be silently wrong.",
    },
    {
      id: "fail-before-commit",
      title: "The database fails before the commit",
      description: "A new order with key k-8 fails while writing its outbox row. The transaction rolls back.",
      systemState: "CLEAN: no k-8 order, key, or event; the retry creates it normally.",
      metrics: { orders: 2, keys: 2, outbox_events: 2, failed_attempts: 1 },
      explanation: "Had the key been stored on its own first, every retry would be told an order exists that never did.",
    },
  ],
});
