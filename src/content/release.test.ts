import { describe, expect, it } from "vitest";

import { learningPath } from "./registry";
import { READY_LESSON_COUNT, isLessonReady } from "./release";

describe("ready lessons (temporary)", () => {
  it("are the first lessons on the trail, through the count", () => {
    expect(isLessonReady(1)).toBe(true);
    expect(isLessonReady(READY_LESSON_COUNT)).toBe(true);
    expect(isLessonReady(READY_LESSON_COUNT + 1)).toBe(false);
  });

  it("are the first forty-two lessons on the trail", () => {
    expect(learningPath.slice(0, READY_LESSON_COUNT).map((m) => m.lesson.slug)).toEqual([
      "circuit-breaker-recovery",
      "graceful-degradation",
      "duplicate-writes",
      "taskgroup",
      "to-thread",
      "context-vars",
      "missing-supply-crate",
      "silent-relay",
      "shipment-arrived-twice",
      "fractured-watch",
      "badge-without-bloodline",
      "yesterdays-weather",
      "distributed-systems-failure-recovery-01",
      "request-deadlines",
      "concurrency-limits",
      "read-after-write-consistency",
      "fault-injection",
      "deadlines-and-concurrency",
      "backpressure-and-queues",
      "cancellation-and-rollback",
      "exception-groups",
      "async-iterators",
      "backpressure-and-failures",
      "optimistic-concurrency",
      "distributed-tracing",
      "service-contracts",
      "dataclasses-and-value-objects",
      "configured-callables-and-errors",
      "service-boundaries",
      "isolation-and-invariants",
      "transactional-outbox",
      "replay-safe-consumers",
      "single-dispatch",
      "descriptors",
      "pytest-fixtures",
      "outbox-and-replay-safety",
      "error-budgets",
      "queue-tracing",
      "green-dashboard",
      "missing-dispatch",
      "yesterdays-orders",
      "out-of-order",
      "clocks-disagree",
      "find-the-counterexample",
      "preserve-the-contract",
      "dispatch-manifest",
      "sagas-and-clock-skew",
      "replication-and-quorums",
      "late-dispatch",
      "one-truth-many-copies",
      "wait-for-the-signal",
      "ghosts-in-the-registry",
      "one-contract",
      "fifth-outpost",
      "missing-dispatches",
      "incomplete-signal",
      "close-every-gate",
      "yesterdays-coordinates",
      "data-distribution-and-repair",
      "crowded-claim",
      "rebuilding-the-bridge",
      "terms-of-entry",
      "mutant-in-the-machine",
      "testing-assumptions",
    ]);
  });
});
