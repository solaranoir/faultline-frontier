// Authored definitions (7.6, issue 91; decision issue 365, item 4; decision issue 380, item 2).
// Data only. A published version never changes; a change is a new version.
// Each seal lists its route's required lessons as the route stood when the
// seal was written: a change to the route is a new seal version.

import type { Rule, SealDefinition } from "./types";

const route = (seal: string, lessons: readonly string[]): Rule => ({
  type: "all",
  id: seal,
  children: [
    { type: "evidence", id: `${seal}/completed`, match: "lesson-completed", items: lessons, atLeast: lessons.length, distinct: "item" },
    { type: "evidence", id: `${seal}/quizzes`, match: "quiz-passed", items: lessons, atLeast: lessons.length, distinct: "item" },
  ],
});

const REASON = "Proposed in decision issue 380 (item 2); publication waits on the owner's sign-off.";

/** One seal per Atlas Route: every required lesson completed and its quiz passed. Supplementary labs never count. */
export const sealDefinitions: readonly SealDefinition[] = [
  {
    id: "seal-surviving-the-cascade",
    version: 1,
    status: "draft",
    title: "Surviving the Cascade",
    route: "surviving-the-cascade",
    requirement: route("seal-surviving-the-cascade", ["circuit-breaker-recovery", "graceful-degradation", "retries-and-shutdown", "green-dashboard"]),
    draftReasons: [REASON],
  },
  {
    id: "seal-integrity-trail",
    // Version 2 (issue 330): The Missing Dispatch and Yesterday's Orders
    // joined the route. Version 3 (issue 343): Test the Assumptions left it,
    // since it is now the token-bucket testing lab.
    version: 3,
    status: "draft",
    title: "The Integrity Trail",
    route: "integrity-trail",
    requirement: route("seal-integrity-trail", ["duplicate-writes", "outbox-and-replay-safety", "missing-dispatch", "yesterdays-orders", "retries-and-shutdown", "phantom-commit"]),
    draftReasons: [REASON],
  },
  {
    id: "seal-concurrent-frontier",
    version: 1,
    status: "draft",
    title: "The Concurrent Frontier",
    route: "concurrent-frontier",
    requirement: route("seal-concurrent-frontier", ["to-thread", "taskgroup", "deadlines-and-concurrency", "stale-marshal", "retries-and-shutdown"]),
    draftReasons: [REASON],
  },
  {
    id: "seal-signals-in-the-dark",
    // Version 2 (issue 338): Following the Signal replaced Correct at the
    // Boundary on the route when the lesson was split. Version 3 (issue
    // 326): The Burning Ledger and Follow the Freight joined the route.
    version: 3,
    status: "draft",
    title: "Signals in the Dark",
    route: "signals-in-the-dark",
    requirement: route("seal-signals-in-the-dark", ["context-vars", "distributed-tracing", "queue-tracing", "what-happened-vs-known", "error-budgets", "green-dashboard"]),
    draftReasons: [REASON],
  },
  {
    id: "seal-reliability-engineers-trail",
    // Version 2 (issue 343): The Crowded Claim and The Mutant in the Machine
    // joined the route, before the token-bucket lab.
    version: 2,
    status: "draft",
    title: "The Reliability Engineer’s Trail",
    route: "reliability-engineers-trail",
    requirement: route("seal-reliability-engineers-trail", ["duplicate-writes", "crowded-claim", "mutant-in-the-machine", "testing-assumptions", "controlling-downstream-work", "recovery-stampede", "green-dashboard"]),
    draftReasons: [REASON],
  },
];
