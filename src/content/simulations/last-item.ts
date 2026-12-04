import { SimulationSchema } from "../../schemas/simulation";

export const lastItemSimulation = SimulationSchema.parse({
  id: "sim-last-item-01",
  title: "The Last Antenna Kit",
  description:
    "Twenty buyers want the last antenna kit in the Radio Atlas store. Step through the checkout as each layer of protection is added.",
  category: "database",
  initialState:
    "Stock for antenna-kit is 1. Twenty checkout requests arrive within a few milliseconds, spread across two server processes.",
  learningObjective:
    "See which protections cover one row, which cover the whole operation, and which only cover one process.",
  steps: [
    {
      id: "check-then-act",
      title: "Read, check, write",
      description:
        "Each request reads quantity = 1, checks that it is above zero, and writes quantity - 1.",
      systemState:
        "OVERSOLD: 7 requests read 1 before any of them wrote. Seven orders are confirmed for one kit.",
      metrics: { stock_start: 1, confirmed_orders: 7, stock_end: 0 },
      explanation:
        "The check was true when read and false when written. The gap between them is the bug.",
    },
    {
      id: "process-lock",
      title: "Add an asyncio.Lock",
      description:
        "reserve() now runs inside async with lock. Each process lets one coroutine at a time through.",
      systemState:
        "STILL OVERSOLD: each of the two processes has its own lock, and each sells the kit once.",
      metrics: { processes: 2, locks: 2, confirmed_orders: 2 },
      explanation:
        "An asyncio.Lock coordinates coroutines in one event loop, not servers sharing a database.",
    },
    {
      id: "conditional-update",
      title: "Let the database decide",
      description:
        "reserve() runs UPDATE inventory SET quantity = quantity - 1 WHERE sku = ? AND quantity > 0 and checks rowcount.",
      systemState:
        "CORRECT: one UPDATE matches a row; nineteen match none and are rejected. Stock ends at 0.",
      metrics: { confirmed_orders: 1, rejected: 19, stock_end: 0 },
      explanation:
        "Compare-and-swap in SQL: the condition and the write happen as one step, across every process.",
    },
    {
      id: "lost-response",
      title: "The retry after a lost response",
      description:
        "The winner's response is lost on the way back. The client retries with the same idempotency key.",
      systemState:
        "IDEMPOTENT: the key's PRIMARY KEY rejects a second reservation row, the second decrement rolls back, and the retry reports success.",
      metrics: { retries: 1, units_taken: 1, reservations: 1 },
      explanation:
        "The stock change and the reservation row commit in one transaction, so the constraint can undo both.",
    },
    {
      id: "compensation",
      title: "Payment fails, then the release fails",
      description:
        "The card is declined. The saga records that the reservation must be released, but the first release attempt times out.",
      systemState:
        "RECOVERABLE: the order stays in compensating; a recovery job retries the release, which returns the kit exactly once.",
      metrics: { release_attempts: 2, units_returned: 1, stock_end: 1 },
      explanation:
        "Compensation is durable and idempotent, so a failure during recovery delays it but never loses it.",
    },
  ],
});
