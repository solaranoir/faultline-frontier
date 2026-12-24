import { SimulationSchema } from "../../schemas/simulation";

/** One Truth, Many Copies: Testing Linearizability (issue 334). */
export const oneTruthManyCopiesSimulation = SimulationSchema.parse({
  id: "sim-one-truth-many-copies",
  title: "The History on Trial",
  description:
    "Record operations on one register with invocation and response times, then check histories: an overlapping read, a stale read, a new-old inversion, a sequentially consistent history and a checker that refuses malformed input.",
  category: "database",
  initialState:
    "One register starts at 10. Every operation is recorded with its client, kind, value, invocation time and response time, all from one clock.",
  learningObjective:
    "See how intervals and a sequential specification decide linearizability, and what a small checker can and cannot conclude.",
  steps: [
    {
      id: "overlap",
      title: "A read overlaps a write",
      description:
        "A writes 20 from t = 0 to 2. B reads from t = 1 to 3 and gets 10.",
      systemState:
        "LEGAL: place B's read before the write. Had it returned 20, placing it after would also be legal.",
      metrics: { operations: 2, linearizable: 1 },
      explanation:
        "Concurrent operations may take effect in either order.",
    },
    {
      id: "stale",
      title: "A read after a completed write",
      description:
        "A writes 20 from t = 0 to 1. B reads from t = 2 to 3 and gets 10.",
      systemState:
        "ILLEGAL: the write finished before the read began, so the read must see 20.",
      metrics: { operations: 2, linearizable: 0 },
      explanation:
        "Real-time precedence: a.end < b.start means a comes first.",
    },
    {
      id: "inversion",
      title: "The new-old inversion",
      description:
        "A slow write of 20 runs from t = 0 to 10. B reads 20 from t = 1 to 2; C reads 10 from t = 3 to 4.",
      systemState:
        "ILLEGAL: B needs the write before t = 2 and C needs it after t = 3. Each read alone with the write is legal.",
      metrics: { operations: 3, linearizable: 0, legal_pairs: 2 },
      explanation:
        "This is the quorum store's history from Copies Have Obligations, convicted.",
    },
    {
      id: "sequential",
      title: "A weaker model",
      description:
        "The stale-read history, checked for sequential consistency instead.",
      systemState:
        "ALLOWED: order B's read before A's write; each client's own order is kept.",
      metrics: { linearizable: 0, sequentially_consistent: 1 },
      explanation:
        "Sequential consistency ignores real time between clients. Name the model before calling a history a bug.",
    },
    {
      id: "scope",
      title: "What the checker refuses",
      description:
        "A history includes an operation of kind 'cas', and another whose response precedes its invocation.",
      systemState:
        "REJECTED: ValueError. The checker covers completed reads and writes on one register, and says so.",
      metrics: { histories_judged: 0, histories_refused: 2 },
      explanation:
        "A checker that guesses about input it doesn't understand gives confident wrong answers. Pending and uncertain operations need a checker that models them.",
    },
  ],
});
