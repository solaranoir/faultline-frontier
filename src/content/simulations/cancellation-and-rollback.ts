import { SimulationSchema } from "../../schemas/simulation";

/** Issue 322: Accepting Work Isn't Finishing It's cancellation step, expanded. */
export const cancellationAndRollbackSimulation = SimulationSchema.parse({
  id: "sim-cancellation-and-rollback",
  title: "The Client Hung Up",
  description:
    "Follow a 100-dollar transfer at the Assay Bank as the client gives up at different moments: before commit, after commit, and on the retry.",
  category: "database",
  initialState:
    "The rancher's app sends a transfer with a 2-second timeout. The bank debits the account inside a database transaction.",
  learningObjective:
    "See which effects cancellation can prevent and which it cannot, and why the retry after an unknown outcome must be idempotent.",
  steps: [
    {
      id: "cancel-not-rollback",
      title: "Incident: Charged twice",
      description:
        "The app cancels its request after 2 seconds. The bank's transaction committed at 1.9 seconds; the reply was slow. The rancher taps Retry and is debited again.",
      systemState:
        'BROKEN: two debits of 100 dollars; the app showed "transfer failed" both times it gave up.',
      metrics: { client_timeout_ms: 2000, committed_at_ms: 1900, debits: 2 },
      explanation:
        'Cancellation stops the caller, not work that already finished elsewhere. The app treated "I stopped waiting" as "it didn\'t happen".',
    },
    {
      id: "states",
      title: "Analysis: How far did it get?",
      description:
        "The transfer can be not sent, sent but not started, in progress, committed but unacknowledged, or acknowledged. A cancellation after sending leaves the app unable to tell which.",
      systemState: "AMBIGUOUS: the app knows only that it stopped waiting.",
      metrics: { possible_states_after_cancel: 3, outcome_known: 0 },
      explanation:
        "An unknown outcome has two safe responses: look it up, or retry in a way that cannot apply twice.",
    },
    {
      id: "cancel-before-commit",
      title: "Case 1: Cancelled before commit",
      description:
        "The client cancels while the transaction is still open. The boundary catches CancelledError (a BaseException), rolls back, releases the connection and re-raises.",
      systemState:
        "ROLLED BACK: balance unchanged; connection back in the pool; caller sees CancelledError.",
      metrics: { balance_change: 0, rollbacks: 1, open_connections: 0 },
      explanation:
        "Cleanup written as except Exception would have missed this: CancelledError is not an Exception, and the open transaction would have gone back to the pool.",
    },
    {
      id: "cancel-after-commit",
      title: "Case 2: Cancelled after commit",
      description:
        "The commit was applied; only the acknowledgement was slow. The boundary does not try to roll back, releases the connection and lets the cancellation propagate.",
      systemState:
        "COMMITTED: the debit stands; the caller cannot know it from the cancellation alone.",
      metrics: { balance_change: -100, rollbacks: 0, open_connections: 0 },
      explanation:
        "After commit starts, rollback is wrong and impossible. The only remaining tool is an idempotent retry.",
    },
    {
      id: "idempotent-retry",
      title: "Repair: Retry with the same request id",
      description:
        "The app sends request id req-7 with every attempt. The bank records the id in the same transaction as the debit, so the retry finds it and changes nothing.",
      systemState:
        "SAFE: one debit, however many times the rancher taps Retry.",
      metrics: { attempts: 2, debits: 1 },
      explanation:
        "Record the request id with the effect, in one transaction: both commit or neither does.",
    },
  ],
});
