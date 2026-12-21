import { SimulationSchema } from "../../schemas/simulation";

export const missingSupplyCrateSimulation = SimulationSchema.parse({
  id: "sim-missing-supply-crate",
  title: "Two Orders, One Count",
  description:
    "Two orders read the same stock before either writes. Watch an update vanish, then replay the orders with an atomic conditional update. An illustration of the schedule, not running Python.",
  category: "concurrency",
  initialState: "inventory: crate stock=10; order A and order B arrive together",
  learningObjective:
    "See how a read-modify-write loses an update under concurrency, and how an atomic conditional update keeps the invariant: final stock = start - successful purchases.",
  steps: [
    {
      id: "both-read",
      title: "Both orders read 10",
      description: "Order A runs SELECT stock and gets 10. Before A writes, order B runs the same SELECT and also gets 10.",
      systemState: "stock=10; A holds stock=10 in memory; B holds stock=10 in memory",
      metrics: { stock: 10, purchasesReported: 0, cratesShipped: 0 },
      explanation:
        "Each order now holds a copy of the stock in Python. Nothing has gone wrong yet, but both copies will be stale the moment either order writes. This is the gap the lesson's racy handler leaves between its read and its write.",
    },
    {
      id: "a-writes",
      title: "A writes 9",
      description: "A computes 10 - 1 and runs UPDATE inventory SET stock = 9, then commits. Outpost A is told its crate is coming.",
      systemState: "stock=9; B still holds stock=10 in memory",
      metrics: { stock: 9, purchasesReported: 1, cratesShipped: 1 },
      explanation: "A's result is correct on its own. B's copy is now out of date, and B doesn't know.",
    },
    {
      id: "b-overwrites",
      title: "B writes 9 over it",
      description: "B computes 10 - 1 from its stale copy and runs UPDATE inventory SET stock = 9. It commits and reports success.",
      systemState: "stock=9; two purchases reported; invariant broken (10 - 2 should be 8)",
      metrics: { stock: 9, purchasesReported: 2, cratesShipped: 2 },
      explanation:
        "A lost update: B's write replaced A's instead of building on it. No exception was raised and both orders reported success. Only comparing the final stock with the number of successful purchases reveals it.",
    },
    {
      id: "atomic-replay",
      title: "Replay with an atomic update",
      description:
        "Reset to 10. Both orders now run UPDATE inventory SET stock = stock - 1 WHERE item = 'crate' AND stock >= 1. The database applies them one at a time.",
      systemState: "A: 10 -> 9, rowcount=1; B: 9 -> 8, rowcount=1; stock=8",
      metrics: { stock: 8, purchasesReported: 2, cratesShipped: 2 },
      explanation:
        "The check and the change happen in one statement, against the current value, so there is no stale copy to write back. The invariant holds: 10 - 2 = 8.",
    },
    {
      id: "last-crate",
      title: "One crate, two orders",
      description: "Stock is 1. Both orders run the same conditional UPDATE at the same moment.",
      systemState: "first UPDATE: 1 -> 0, rowcount=1; second UPDATE: WHERE stock >= 1 fails, rowcount=0; stock=0",
      metrics: { stock: 0, purchasesReported: 1, cratesShipped: 1 },
      explanation:
        "Exactly one order gets the crate and the other is told no, from rowcount. The stock never goes negative, which is the second half of the invariant. A test asserts both numbers: one success, final stock 0.",
    },
  ],
});
