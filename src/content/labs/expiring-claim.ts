import type { LabDefinition } from "../../schemas/lab";

export const expiringClaimLab: LabDefinition = {
  id: "lease-expiration-lab",
  lessonSlug: "expiring-claim",
  title: "The Lease Expiration Lab",
  summary:
    "Two workers compete for one lease on the propagation forecast. Each work unit takes 2 seconds, and the result is written to storage with the worker's fencing token. Workers sometimes freeze (garbage collection, VM migration), and worker A's clock can drift. Keep every accepted write safe without stalling the work.",
  model: { id: "expiring-lease", version: 1 },
  seed: 34,
  durationMs: 120_000,
  initialControls: {
    leaseTtl: 10,
    renewAt: "0.33",
    pausesPerMinute: 3,
    pauseSeconds: 10,
    skewA: 0,
    selfCheck: "yes",
    fencing: "no",
  },
  highlights: ["unsafe", "fenced", "productivity"],
  goals: [
    {
      id: "no-unsafe-writes",
      description: "No unsafe writes: nothing accepted after the lease moved on",
      metric: "unsafe",
      comparison: "<=",
      value: 0,
    },
    {
      id: "useful-work-80",
      description: "Useful work at or above 80% of what one worker could do",
      metric: "productivity",
      comparison: ">=",
      value: 80,
    },
  ],
  experiments: [
    "Run the defaults. When the lease holder freezes for longer than the lease, the other worker takes over, and the frozen worker's finished result still lands when it wakes. Watch unsafe writes.",
    "Turn off the workers' own lease check. Nothing changes: the check happened before the pause, so a worker cannot notice its own freeze.",
    "Turn on fencing. Unsafe writes drop to zero and stale writes are rejected instead. Useful work is still low, because a frozen holder keeps the lease for its full length.",
    "With fencing on, shorten the lease to 4 seconds, then try 30. A shorter lease fails over faster but needs more renewals.",
    "Set worker A's clock 20 seconds behind. It renews late and believes it still holds the lease. Then set it 30 seconds ahead and watch it grab and drop the lease.",
  ],
};
