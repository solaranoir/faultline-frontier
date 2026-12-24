import { SimulationSchema } from "../../schemas/simulation";

/** The Missing Dispatch: Reorder Buffers and Sequence Gaps (issue 330). */
export const missingDispatchSimulation = SimulationSchema.parse({
  id: "sim-missing-dispatch",
  title: "The Missing Dispatch",
  description:
    "Feed account A's ledger entries to a naive heap buffer and a guarded one: a late copy, a duplicate, a gap that won't close, and a restart.",
  category: "messaging",
  initialState:
    "Account A's ledger entries carry sequence numbers 1 to 6 and must be applied in order. Two buffers read the same deliveries: a heap that pushes everything, and a buffer that classifies each delivery before storing it, with a capacity of 100 and a 30-second gap timeout.",
  learningObjective:
    "See how one late copy stops a naive heap, how classifying deliveries prevents it, and how a gap timer, recovery and a durable checkpoint finish the job.",
  steps: [
    {
      id: "late-copy",
      title: "A late copy of entry 1",
      description:
        "Entry 1 is released by both buffers. Then the broker redelivers entry 1, and entry 3 arrives.",
      systemState:
        "DIVERGED: the heap holds the stale 1 at its top; the guarded buffer dropped it as already released.",
      metrics: { heap_top: 1, heap_next_expected: 2, guarded_next_expected: 2, dropped_late_copies: 1 },
      explanation:
        "Nothing removes an entry smaller than the next expected number, so the heap can never release past it.",
    },
    {
      id: "entry-2",
      title: "Entry 2 arrives",
      description:
        "The missing entry 2 finally arrives at both buffers.",
      systemState:
        "STUCK vs RELEASED: the heap releases nothing; the guarded buffer releases 2 and 3.",
      metrics: { heap_released: 0, guarded_released: 2, guarded_checkpoint: 3 },
      explanation:
        "No error was raised. The heap's stream simply stopped, which is the hardest failure to notice.",
    },
    {
      id: "conflict",
      title: "Same number, different payload",
      description:
        "Entry 5 arrives with deposit 20, then again with deposit 70, while 4 is missing.",
      systemState:
        "CONFLICT: the guarded buffer keeps the first entry 5 and raises ConflictingEvent for the second.",
      metrics: { waiting: 1, conflicts: 1, duplicates: 0 },
      explanation:
        "An equal payload would be a harmless duplicate. Two different events can't share one place in the stream, so the buffer refuses to guess.",
    },
    {
      id: "gap",
      title: "A gap that won't close",
      description:
        "Entry 4 doesn't come. Thirty seconds pass on the monotonic clock with entry 5 waiting.",
      systemState:
        "STALLED at 4: the buffer reports the gap and fetches entry 4 from the producer's log.",
      metrics: { gap_age_s: 30, gap_timeout_s: 30, missing_seq: 4, skipped: 0 },
      explanation:
        "Recovery asks the source of truth. Skipping a ledger entry would make every later balance wrong, so it is not done silently.",
    },
    {
      id: "restart",
      title: "Crash and restart",
      description:
        "Entry 6 is received but not yet applied when the process crashes. The checkpoint in the database says 5.",
      systemState:
        "RESUMED at 6: the new buffer starts at checkpoint + 1; the broker redelivers 6, and it is applied once.",
      metrics: { checkpoint: 5, buffer_start: 6, redelivered: 1, applied_twice: 0 },
      explanation:
        "Received is not applied. Acknowledge after the checkpoint commits, and restart from the checkpoint, not from memory.",
    },
  ],
});
