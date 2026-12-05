import { SimulationSchema } from "../../schemas/simulation";

export const expiringClaimSimulation = SimulationSchema.parse({
  id: "sim-expiring-claim-01",
  title: "The Lease Expiration Lab",
  description:
    "Advance a virtual clock through one lease on the propagation forecast: a pause, an expiry, a takeover, and a stale write.",
  category: "concurrency",
  initialState:
    "At 0 s worker A acquires a 10 s lease on the forecast and receives fencing token 1. The storage has accepted no writes yet.",
  learningObjective:
    "See that time decides when a lease ends, but the fencing check at the storage decides whose write counts.",
  steps: [
    {
      id: "renew",
      title: "A renews on schedule",
      description:
        "At 3 s and 6 s A renews, each time extending the lease to 10 s from now.",
      systemState: "HELD: A's lease now expires at 16 s.",
      metrics: { clock_s: 6, token: 1, expires_at_s: 16, renewals: 2 },
      explanation: "Renewing at a third of the lease time leaves room for one slow renewal.",
    },
    {
      id: "pause",
      title: "A freezes",
      description:
        "At 6.5 s A enters a long garbage-collection pause. Its renewal task cannot run either.",
      systemState: "PAUSED: A still believes it owns the forecast; the lease keeps counting down.",
      metrics: { clock_s: 15.999, token: 1, expires_at_s: 16, b_attempts_rejected: 1 },
      explanation: "B tries at 15.999 s and is rejected: 1 ms before expiry the lease still holds.",
    },
    {
      id: "takeover",
      title: "The lease expires; B takes over",
      description:
        "At exactly 16 s the lease expires. B acquires it, receives token 2, and writes a new forecast.",
      systemState: "B OWNS: the storage's newest token is 2.",
      metrics: { clock_s: 16, token: 2, accepted_writes: 1 },
      explanation: "Expiry is exclusive: at exactly expires_at the lease is gone.",
    },
    {
      id: "stale-write",
      title: "A wakes up and writes",
      description:
        "At 46 s A resumes, unaware of the pause, and writes its forecast with token 1.",
      systemState: "REJECTED: token 1 is older than token 2, so B's forecast survives.",
      metrics: { clock_s: 46, write_token: 1, newest_token: 2, rejected_writes: 1 },
      explanation: "A could not have noticed its own pause. Only the storage-side check is reliable.",
    },
    {
      id: "skew",
      title: "A clock running 30 s ahead",
      description:
        "A third service whose clock runs 30 s fast issues a token. The validator allows 5 s of skew.",
      systemState: "REJECTED: the token appears to be issued 30 s in the future, and an alert fires for the clock.",
      metrics: { skew_s: 30, leeway_s: 5, accepted: 0 },
      explanation: "Leeway absorbs normal drift; it is not a fix for a broken clock.",
    },
  ],
});
