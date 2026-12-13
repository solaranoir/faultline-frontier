import type { LabDefinition } from "../../schemas/lab";

export const lastItemLab: LabDefinition = {
  id: "last-item-lab",
  lessonSlug: "last-item",
  title: "The Last Antenna Kit",
  summary:
    "Twenty antenna kits, ten buyers a second, and two app servers. A checkout takes a kit, charges the buyer, and confirms the order. Some payments fail and the kit must be released, some releases fail too, and some confirmations are lost so the buyer retries. Sell every kit exactly once.",
  model: { id: "last-item", version: 1 },
  seed: 8,
  durationMs: 30_000,
  initialControls: {
    servers: 2,
    reservation: "check-then-write",
    paymentFailure: 20,
    releaseFailure: 30,
    compensation: "once",
    lostResponses: 10,
    idempotencyKey: "no",
  },
  highlights: ["oversold", "duplicates", "stranded"],
  goals: [
    { id: "no-overselling", description: "Nothing oversold", metric: "oversold", comparison: "<=", value: 0 },
    { id: "no-duplicates", description: "No buyer charged twice", metric: "duplicates", comparison: "<=", value: 0 },
    { id: "no-stranded", description: "No units stranded by a failed release", metric: "stranded", comparison: "<=", value: 0 },
    { id: "all-sold", description: "All 20 kits sold", metric: "sold", comparison: ">=", value: 20 },
  ],
  experiments: [
    "Run the defaults. Two checkouts read the same stock, both write stock − 1, and both get a kit: the warehouse is oversold.",
    "Use the in-process lock with one server: no overselling, but fewer kits sell, because a release that lands during a locked checkout is overwritten. Then add a second server: the lock no longer coordinates anything.",
    "Switch to the conditional update. The database decides in one statement, so overselling stops on any number of servers.",
    "Make compensation durable. Failed releases are retried until they succeed, so no kit is stranded.",
    "Turn on idempotency keys. A retried checkout returns the original order instead of charging the buyer again.",
  ],
};
