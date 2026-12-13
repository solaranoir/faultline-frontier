import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { randomStream } from "../random";
import { SimulationRun } from "../run";
import type { ScheduledEvent } from "../scheduler";
import { fakeContext } from "./model-testing";
import {
  poisonedDispatchModel as model,
  REDELIVERY_MS,
  RETRY_DELAY_MS,
  VALIDATE_MS,
  type DispatchState,
} from "./poisoned-dispatch";

function setup(values: ControlValues = {}) {
  const harness = fakeContext<string, never>(0);
  const state = model.init(
    harness.context as never,
    validateControls(model.controls, values),
  );
  harness.scheduled.length = 0;
  const handle = (type: string, at: number, payload: object) => {
    harness.context.now = at;
    model.handle(
      state,
      {
        type,
        at,
        priority: 0,
        payload,
        sequence: 0,
        id: "e",
      } as ScheduledEvent<never, never>,
      harness.context as never,
    );
  };
  const of = (type: string) =>
    harness.scheduled.filter((draft) => draft.type === type);
  const fire = (draft: (typeof harness.scheduled)[number]) =>
    handle(draft.type, draft.at, draft.payload as object);
  const last = (type: string) => of(type).at(-1)!;
  return {
    ...harness,
    state,
    handle,
    of,
    fire,
    last,
    metrics: () => model.measure(state, harness.context.now),
  };
}

/** One partition; message 0 malformed (draw 0 < chance), the rest valid. */
function onePartition(values: ControlValues = {}) {
  const t = setup({ partitions: 1, malformedPercent: 10, ...values });
  t.draws["malformed#0"] = 0;
  t.draws["malformed"] = 0.99;
  t.handle("produce", 0, { id: 0 });
  t.handle("produce", 1, { id: 1 });
  return t;
}

describe("poisoned-dispatch transitions", () => {
  it("produce: a message joins partition id mod N; the worker starts on the head", () => {
    const t = setup({ partitions: 4 });
    t.handle("produce", 0, { id: 6 });
    expect(t.state.partitions[2].queue).toHaveLength(1);
    expect(t.state.partitions[2].busy).toBe(true);
    expect(t.of("attemptDone")).toHaveLength(1);
    expect(t.last("produce")).toMatchObject({ at: 50, payload: { id: 7 } });
  });

  it("a valid message written to the store is acknowledged; the next one starts", () => {
    const t = setup({ partitions: 1 });
    t.draws["malformed"] = 0.99;
    t.handle("produce", 0, { id: 0 });
    t.handle("produce", 1, { id: 1 });
    t.fire(t.of("attemptDone")[0]);
    expect(t.metrics()).toMatchObject({ processed: 1, pending: 1 });
    expect(t.of("attemptDone")).toHaveLength(2);
  });

  it("a malformed message fails validation every time; it blocks the messages behind it", () => {
    const t = onePartition({ policy: "naive" });
    expect(t.of("attemptDone")[0]).toMatchObject({
      at: VALIDATE_MS,
      payload: { ok: false, permanent: true },
    });
    for (let i = 0; i < 10; i++) {
      t.fire(t.last("attemptDone"));
      expect(t.last("resume").at).toBe(t.context.now + RETRY_DELAY_MS);
      t.fire(t.last("resume"));
    }
    expect(t.metrics()).toMatchObject({
      processed: 0,
      pending: 2,
      validPending: 1,
      blockedPartitions: 1,
      maxAttemptsOnPoison: 11,
    });
  });

  it("bounded: after 1 + the budget attempts the message is quarantined, then acknowledged", () => {
    const t = onePartition({ policy: "bounded", retryBudget: 2 });
    for (let attempt = 1; attempt <= 3; attempt++) {
      t.fire(t.last("attemptDone"));
      if (attempt < 3) t.fire(t.last("resume"));
    }
    expect(t.of("quarantineDone")).toHaveLength(1);
    expect(t.metrics()).toMatchObject({ quarantined: 0, pending: 2 }); // not acknowledged before the write
    t.fire(t.last("quarantineDone"));
    expect(t.metrics()).toMatchObject({
      quarantined: 1,
      pending: 1,
      maxAttemptsOnPoison: 3,
      blockedPartitions: 0,
    });
  });

  it("classify: a permanent failure is quarantined on the first attempt", () => {
    const t = onePartition({ policy: "classify" });
    t.fire(t.last("attemptDone"));
    expect(t.of("resume")).toHaveLength(0);
    t.fire(t.last("quarantineDone"));
    expect(t.metrics()).toMatchObject({
      quarantined: 1,
      maxAttemptsOnPoison: 1,
      poisonAttempts: 1,
    });
  });

  it("classify: a transient failure is retried, then left unacknowledged and redelivered", () => {
    const t = setup({ partitions: 1, policy: "classify", retryBudget: 1 });
    t.draws["malformed"] = 0.99;
    t.fault("outage", "store");
    t.handle("produce", 0, { id: 0 });
    t.fire(t.last("attemptDone"));
    t.fire(t.last("resume"));
    t.fire(t.last("attemptDone"));
    expect(t.last("resume").at).toBe(t.context.now + REDELIVERY_MS);
    expect(t.metrics()).toMatchObject({
      redeliveries: 1,
      quarantined: 0,
      pending: 1,
      transientFailures: 2,
    });
    expect(t.state.partitions[0].queue[0].attempts).toBe(0);
  });

  it("bounded: a store outage can quarantine a valid message", () => {
    const t = setup({ partitions: 1, policy: "bounded", retryBudget: 0 });
    t.draws["malformed"] = 0.99;
    t.fault("outage", "store");
    t.handle("produce", 0, { id: 0 });
    t.fire(t.last("attemptDone"));
    t.fire(t.last("quarantineDone"));
    expect(t.metrics()).toMatchObject({ quarantined: 1, quarantinedValid: 1 });
  });

  it("a failed quarantine write is retried; the message stays pending", () => {
    const t = onePartition({ policy: "classify" });
    t.fault("outage", "quarantine");
    t.fire(t.last("attemptDone"));
    t.fire(t.last("quarantineDone"));
    expect(t.metrics()).toMatchObject({ quarantined: 0, pending: 2 });
    t.faults.length = 0;
    t.fire(t.last("resume"));
    t.fire(t.last("quarantineDone"));
    expect(t.metrics()).toMatchObject({ quarantined: 1, pending: 1 });
  });

  it("a malformed burst raises the share of bad messages", () => {
    const t = setup({ malformedPercent: 0 });
    t.fault("malformed", "producer", { percent: 100 });
    t.handle("produce", 0, { id: 0 });
    expect(t.state.partitions[0].queue[0].malformed).toBe(true);
  });
});

describe("poisoned-dispatch experiment", () => {
  function run(
    controls: ControlValues,
    seed = 9,
    faults: FaultPolicy[] = [],
    durationMs = 30_000,
  ) {
    const r = new SimulationRun(model, { seed, durationMs, controls, faults });
    r.runToEnd();
    return r;
  }
  const storeDown: FaultPolicy[] = [
    {
      id: "db",
      type: "outage",
      target: "store",
      atMs: 10_000,
      durationMs: 3_000,
      params: {},
    },
  ];

  it("naive retry (counterexample): malformed messages block every partition", () => {
    const m = run({ policy: "naive" }).metrics();
    expect(m.blockedPartitions).toBe(4);
    expect(Number(m.validPending)).toBeGreaterThan(400);
    expect(Number(m.maxAttemptsOnPoison)).toBeGreaterThan(100);
  });

  it("classify and quarantine (passing): valid messages are processed; one attempt per bad message", () => {
    const m = run({ policy: "classify" }).metrics();
    expect(m).toMatchObject({
      maxAttemptsOnPoison: 1,
      quarantinedValid: 0,
      blockedPartitions: 0,
    });
    expect(Number(m.validPending)).toBeLessThanOrEqual(1);
  });

  it("a store outage: bounded retry quarantines good messages; classifying doesn't", () => {
    expect(
      Number(
        run({ policy: "bounded" }, 9, storeDown).metrics().quarantinedValid,
      ),
    ).toBeGreaterThan(10);
    const classify = run({ policy: "classify" }, 9, storeDown).metrics();
    expect(classify).toMatchObject({ quarantinedValid: 0 });
    expect(Number(classify.redeliveries)).toBeGreaterThan(0);
  });

  it("property: nothing is lost; attempts on bad messages are bounded; valid messages finish", () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const random = randomStream(seed, "dispatch");
      const controls = {
        policy: random() < 0.5 ? "bounded" : "classify",
        retryBudget: Math.floor(random() * 6),
        partitions: 1 + Math.floor(random() * 8),
        malformedPercent: Math.floor(random() * 21),
        messageRate: 5 * (1 + Math.floor(random() * 6)),
        processMs: 10 + 10 * Math.floor(random() * 3),
      };
      const faults: FaultPolicy[] = [
        {
          id: "db",
          type: "outage",
          target: "store",
          atMs: Math.floor(random() * 10_000),
          durationMs: 1 + Math.floor(random() * 3_000),
          params: {},
        },
        {
          id: "q",
          type: "errors",
          target: "quarantine",
          atMs: Math.floor(random() * 10_000),
          durationMs: 2_000,
          params: { percent: 50 },
        },
        {
          id: "bad",
          type: "malformed",
          target: "producer",
          atMs: Math.floor(random() * 10_000),
          durationMs: 2_000,
          params: { percent: 30 },
        },
      ];
      const r = run(controls, seed, faults);
      const m = r.metrics();
      const label = `seed ${seed}: ${JSON.stringify(controls)}`;
      expect(r.status, label).toBe("completed");
      expect(
        Number(m.processed) + Number(m.quarantined) + Number(m.pending),
        label,
      ).toBe(m.produced);
      const bound =
        controls.policy === "classify" ? 1 : 1 + controls.retryBudget;
      expect(m.maxAttemptsOnPoison, label).toBeLessThanOrEqual(bound);
      // Adequate capacity: each worker busy at most half the time, counting
      // every attempt on a bad message and the pause between attempts.
      const poisonMs = bound * (VALIDATE_MS + RETRY_DELAY_MS);
      const perPartition = controls.messageRate / controls.partitions / 1_000;
      const busy =
        perPartition *
        ((1 - controls.malformedPercent / 100) * controls.processMs +
          (controls.malformedPercent / 100) * poisonMs);
      if (busy > 0.5) continue;
      // Faults end by 13 s; by 30 s every valid message from before 20 s is done.
      checked++;
      const state = r.modelStateForTests as DispatchState;
      const stuck = state.partitions
        .flatMap((p) => p.queue)
        .filter((msg) => !msg.malformed && msg.producedAt < 20_000);
      expect(stuck, label).toEqual([]);
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("a retry budget still costs capacity: retrying every bad message 6 times can starve one partition", () => {
    const controls = {
      policy: "bounded",
      retryBudget: 5,
      partitions: 1,
      malformedPercent: 10,
      messageRate: 25,
      processMs: 20,
    };
    expect(Number(run(controls).metrics().validPending)).toBeGreaterThan(100);
    expect(
      Number(run({ ...controls, policy: "classify" }).metrics().validPending),
    ).toBeLessThanOrEqual(1);
  });

  it("is deterministic", () => {
    expect(run({ policy: "classify" }, 9, storeDown).record()).toEqual(
      run({ policy: "classify" }, 9, storeDown).record(),
    );
  });
});
