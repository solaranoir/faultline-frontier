import {
  SimulationSchema
} from "../../schemas";

export const staleMarshalSimulation = SimulationSchema.parse({
  id: "sim-stale-marshal",
  title: "The Failure Range: Expired Lease, Live Worker",
  description: "Watch a paused worker resume after a new owner takes control. Compare the unsafe write with fenced recovery.",
  category: "concurrency",
  initialState: "record=initial; lease_owner=none; max_token=0",
  learningObjective: "Explain why lease expiration must be paired with atomic fencing at the state store.",
  steps: [
    { id: "lease-a", title: "Worker A takes the lease", description: "A obtains fencing token 7 and prepares a write.", systemState: "owner=A; token=7; record=initial", metrics: { highestToken: 7, acceptedWrites: 0, rejectedWrites: 0 }, explanation: "A is authorized now, but authorization can expire before its work finishes." },
    { id: "pause-a", title: "A pauses", description: "A stalls long enough for its lease to expire.", systemState: "owner=none; A holds stale token 7", metrics: { highestToken: 7, acceptedWrites: 0, rejectedWrites: 0 }, explanation: "A's process still exists. Lease expiry does not terminate its code or revoke a previously constructed write." },
    { id: "lease-b", title: "B takes over", description: "B acquires a new lease with token 8.", systemState: "owner=B; token=8", metrics: { highestToken: 8, acceptedWrites: 0, rejectedWrites: 0 }, explanation: "Monotonically increasing tokens distinguish newer lease epochs from older ones." },
    { id: "write-b", title: "B commits", description: "The store accepts B's write at token 8.", systemState: "record=B-value; stored_token=8", metrics: { highestToken: 8, acceptedWrites: 1, rejectedWrites: 0 }, explanation: "The stored token and record update must be atomic." },
    { id: "unsafe-branch", title: "Counterfactual: no fencing", description: "Without a token check, A could overwrite B after resuming.", systemState: "unsafe hypothetical: record=A-value", metrics: { highestToken: 8, acceptedWrites: 2, rejectedWrites: 0 }, explanation: "This step illustrates the failure mode; it is not an actual write in the protected execution." },
    { id: "reject-a", title: "Fenced recovery", description: "With fencing enabled, A resumes and submits token 7; storage rejects it.", systemState: "protected record=B-value; stored_token=8", metrics: { highestToken: 8, acceptedWrites: 1, rejectedWrites: 1 }, explanation: "Token 7 is older than stored token 8. The authoritative store preserves B's newer state." },
  ],
});

