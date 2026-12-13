import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { randomStream } from "../random";
import { SimulationRun } from "../run";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import {
  COLD_CAPACITY,
  FULL_CAPACITY,
  halfOpenStampedeModel as model,
  RESTART_MS,
  type StampedeState,
} from "./half-open-stampede";
import { fakeContext } from "./model-testing";

function setup(values: ControlValues = {}) {
  const harness = fakeContext<string, never>(0);
  const state = model.init(
    harness.context as never,
    validateControls(model.controls, values),
  );
  harness.scheduled.length = 0;
  const handle = (type: string, at: number, payload: object = {}) => {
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
  const done = () =>
    harness.scheduled.filter((draft) => draft.type === "callDone");
  const finish = (draft: (typeof harness.scheduled)[number], ok?: boolean) =>
    handle("callDone", draft.at, {
      ...(draft.payload as object),
      ...(ok === undefined ? {} : { ok }),
    });
  return {
    ...harness,
    state,
    handle,
    done,
    finish,
    metrics: () => model.measure(state, harness.context.now),
  };
}

/** Put the breaker in a given state the way the model gets there. */
function toState(t: ReturnType<typeof setup>, target: "open" | "half-open") {
  t.fault("outage", "dependency");
  for (let caller = 0; caller < 5; caller++)
    t.handle("arrive", caller, { caller });
  for (const draft of t.done()) t.finish(draft);
  t.faults.length = 0;
  expect(t.state.breaker.state).toBe("open");
  if (target === "half-open") t.handle("halfOpen", 2_005);
  t.scheduled.length = 0;
}

describe("half-open-stampede model: transitions", () => {
  it("starts closed, the dependency warm, the first caller at 0 ms", () => {
    const harness = fakeContext(0);
    const state = model.init(
      harness.context as never,
      validateControls(model.controls, {}),
    );
    expect(state.breaker.state).toBe("closed");
    expect(state.dependency).toMatchObject({
      up: true,
      capacity: FULL_CAPACITY,
      inFlight: 0,
    });
    expect(harness.scheduled).toMatchObject([
      { type: "arrive", at: 0, priority: PRIORITY.dispatch },
    ]);
    expect(model.measure(state, 0).successRate).toBeNull();
  });

  it("CLOSED: a caller is sent to the dependency, and the next caller is scheduled", () => {
    const t = setup();
    t.handle("arrive", 0, { caller: 0 });
    expect(t.scheduled.map((draft) => [draft.type, draft.at])).toEqual([
      ["arrive", 20],
      ["callDone", 100],
    ]);
    expect(t.state.dependency.inFlight).toBe(1);
  });

  it("CLOSED: a success resets the failure count and warms nothing past full", () => {
    const t = setup();
    t.state.breaker.consecutiveFailures = 3;
    t.handle("arrive", 0, { caller: 0 });
    t.finish(t.done()[0]);
    expect(t.state.breaker.consecutiveFailures).toBe(0);
    expect(t.state.dependency.capacity).toBe(FULL_CAPACITY);
    expect(t.metrics()).toMatchObject({ succeeded: 1, successRate: 100 });
  });

  it("CLOSED: the threshold-th failure in a row opens the breaker and starts the cooldown", () => {
    const t = setup({ failureThreshold: 3 });
    for (let caller = 0; caller < 3; caller++)
      t.handle("arrive", caller, { caller });
    const [a, b, c] = t.done();
    t.finish(a, false);
    t.finish(b, false);
    expect(t.state.breaker.state).toBe("closed");
    t.finish(c, false);
    expect(t.state.breaker.state).toBe("open");
    expect(
      t.scheduled
        .filter((draft) => draft.type === "halfOpen")
        .map((draft) => [draft.at, draft.priority]),
    ).toEqual([[c.at + 2_000, PRIORITY.timeout]]);
  });

  it("OPEN: callers are rejected at once, without calling the dependency", () => {
    const t = setup();
    toState(t, "open");
    t.handle("arrive", 500, { caller: 9 });
    expect(t.done()).toEqual([]);
    expect(t.metrics()).toMatchObject({ rejected: 1, breakerState: 2 });
  });

  it("OPEN: results arriving late are counted but don't move the breaker", () => {
    const t = setup({ failureThreshold: 1 });
    t.handle("arrive", 0, { caller: 0 });
    t.handle("arrive", 20, { caller: 1 });
    const [first, second] = t.done();
    t.finish(first, false); // opens
    t.finish(second, true);
    expect(t.state.breaker.state).toBe("open");
    expect(t.metrics()).toMatchObject({ succeeded: 1, failed: 1 });
  });

  it("the cooldown ends: OPEN → HALF_OPEN; a stale cooldown does nothing", () => {
    const t = setup();
    toState(t, "open");
    t.handle("halfOpen", 2_005);
    expect(t.state.breaker).toMatchObject({
      state: "half-open",
      probeSuccesses: 0,
    });
    const epoch = t.state.breaker.epoch;
    t.handle("halfOpen", 2_006);
    expect(t.state.breaker).toMatchObject({ state: "half-open", epoch });
  });

  it("HALF_OPEN, bounded: admits up to the probe limit and rejects the rest at once", () => {
    const t = setup({ halfOpen: "bounded", probeLimit: 2 });
    toState(t, "half-open");
    for (let caller = 10; caller < 14; caller++)
      t.handle("arrive", 3_000 + caller, { caller });
    expect(t.done()).toHaveLength(2);
    expect(t.metrics()).toMatchObject({
      probes: 2,
      maxProbesInFlight: 2,
      rejected: 2,
    });
  });

  it("HALF_OPEN, naive: every caller is a probe", () => {
    const t = setup({ halfOpen: "naive" });
    toState(t, "half-open");
    t.state.dependency.capacity = FULL_CAPACITY;
    for (let caller = 10; caller < 16; caller++)
      t.handle("arrive", 3_000 + caller, { caller });
    expect(t.metrics()).toMatchObject({
      probes: 6,
      maxProbesInFlight: 6,
      rejected: 0,
    });
  });

  it("HALF_OPEN: a failed probe reopens at once", () => {
    const t = setup({ halfOpen: "bounded" });
    toState(t, "half-open");
    t.handle("arrive", 3_000, { caller: 10 });
    t.finish(t.done()[0], false);
    expect(t.state.breaker.state).toBe("open");
    expect(t.metrics()).toMatchObject({ failedProbes: 1, reopens: 1 });
  });

  it("HALF_OPEN: closes only after the configured successes", () => {
    const t = setup({ halfOpen: "bounded", successesToClose: 3 });
    toState(t, "half-open");
    for (let n = 0; n < 3; n++) {
      expect(t.state.breaker.state).toBe("half-open");
      t.handle("arrive", 3_000 + n * 200, { caller: 10 + n });
      t.finish(t.done().at(-1)!);
    }
    expect(t.state.breaker.state).toBe("closed");
    expect(t.metrics()).toMatchObject({
      closes: 1,
      closedEarly: 0,
      breakerState: 0,
    });
  });

  it("a probe from an earlier half-open period doesn't count toward a later one", () => {
    const t = setup({
      halfOpen: "bounded",
      probeLimit: 2,
      successesToClose: 1,
    });
    toState(t, "half-open");
    t.handle("arrive", 3_000, { caller: 10 });
    t.handle("arrive", 3_001, { caller: 11 });
    const [stale, failing] = t.done();
    t.finish(failing, false); // reopens
    t.handle("halfOpen", 5_100); // a new half-open period
    t.finish(stale, true);
    expect(t.state.breaker.state).toBe("half-open");
    expect(t.metrics().closes).toBe(0);
  });

  it("the dependency warms by one per success, up to full", () => {
    const t = setup();
    t.state.dependency.capacity = COLD_CAPACITY;
    t.handle("arrive", 0, { caller: 0 });
    t.finish(t.done()[0]);
    expect(t.state.dependency.capacity).toBe(COLD_CAPACITY + 1);
  });

  it("an overloaded cold dependency fails the call and falls over; calls in flight are lost", () => {
    const t = setup();
    t.state.dependency.capacity = COLD_CAPACITY;
    for (let caller = 0; caller < 3; caller++)
      t.handle("arrive", caller, { caller });
    expect(t.metrics()).toMatchObject({ crashes: 1, dependencyCapacity: 0 });
    expect(
      t.scheduled
        .filter((draft) => draft.type === "restarted")
        .map((draft) => draft.at),
    ).toEqual([2 + RESTART_MS]);
    for (const draft of t.done()) t.finish(draft);
    expect(t.metrics()).toMatchObject({ succeeded: 0, failed: 3 });
  });

  it("restarted: the dependency is back, cold", () => {
    const t = setup();
    t.state.dependency.up = false;
    t.handle("restarted", 1_500);
    expect(t.state.dependency).toMatchObject({
      up: true,
      capacity: COLD_CAPACITY,
    });
  });

  it("an outage loses calls in flight when it starts and leaves the dependency cold when it ends", () => {
    const t = setup();
    t.handle("arrive", 0, { caller: 0 });
    const inFlight = t.done()[0];
    const outage = {
      id: "o",
      type: "outage",
      target: "dependency",
      params: {},
      sinceMs: 10,
      untilMs: 50,
    };
    model.onFault!(t.state, outage, "active", t.context as never);
    t.finish(inFlight, true);
    expect(t.metrics()).toMatchObject({ succeeded: 0, failed: 1 });
    model.onFault!(t.state, outage, "resolved", t.context as never);
    expect(t.state.dependency.capacity).toBe(COLD_CAPACITY);
  });
});

describe("half-open-stampede model: the pilot's experiment", () => {
  const outage: FaultPolicy[] = [
    {
      id: "down",
      type: "outage",
      target: "dependency",
      atMs: 5_000,
      durationMs: 7_000,
      params: {},
    },
  ];
  function run(controls: ControlValues, seed = 21, faults = outage) {
    const r = new SimulationRun(model, {
      seed,
      durationMs: 40_000,
      controls,
      faults,
    });
    r.runToEnd();
    expect(r.status).toBe("completed");
    return r;
  }

  it("counterexample: a naive half-open stampedes the cold dependency and never recovers", () => {
    const m = run({ halfOpen: "naive" }).metrics();
    expect(m.closes).toBe(0);
    expect(m.crashes).toBeGreaterThan(5);
    expect(m.maxProbesInFlight).toBeGreaterThan(1);
  });

  it("passing: one bounded probe at a time recovers, closes once and stays healthy", () => {
    const m = run({
      halfOpen: "bounded",
      probeLimit: 1,
      successesToClose: 5,
    }).metrics();
    expect(m).toMatchObject({
      closes: 1,
      crashes: 0,
      maxProbesInFlight: 1,
      breakerState: 0,
      dependencyCapacity: FULL_CAPACITY,
    });
  });

  it("closing after too few successes reopens the flood: the breaker flaps", () => {
    const m = run({
      halfOpen: "bounded",
      probeLimit: 1,
      successesToClose: 1,
    }).metrics();
    expect(m.closes).toBeGreaterThan(3);
    expect(m.crashes).toBeGreaterThan(3);
  });

  it("without faults the breaker never opens", () => {
    const m = run({ failureProbability: 0 }, 21, []).metrics();
    expect(m).toMatchObject({
      rejected: 0,
      failed: 0,
      closes: 0,
      crashes: 0,
      successRate: 100,
    });
  });

  it("property: probes never exceed the limit; each failed probe reopens; nothing closes early", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = randomStream(seed, "stampede");
      const controls = {
        halfOpen: "bounded",
        probeLimit: 1 + Math.floor(random() * 5),
        successesToClose: 1 + Math.floor(random() * 10),
        failureThreshold: 1 + Math.floor(random() * 10),
        failureProbability: Math.floor(random() * 21),
        requestRate: 10 * (1 + Math.floor(random() * 10)),
        cooldownMs: 500 * (1 + Math.floor(random() * 6)),
      };
      const faults: FaultPolicy[] = [
        {
          id: "down",
          type: "outage",
          target: "dependency",
          atMs: Math.floor(random() * 10_000),
          durationMs: 1 + Math.floor(random() * 10_000),
          params: {},
        },
        {
          id: "slow",
          type: "latency",
          target: "dependency",
          atMs: Math.floor(random() * 30_000),
          durationMs: 5_000,
          params: { extraMs: 50 * (1 + Math.floor(random() * 20)) },
        },
      ];
      const r = run(controls, seed, faults);
      const m = r.metrics();
      const label = `seed ${seed}: ${JSON.stringify(controls)}`;
      expect(m.maxProbesInFlight, label).toBeLessThanOrEqual(
        controls.probeLimit,
      );
      expect(m.reopens, label).toBe(m.failedProbes);
      expect(m.closedEarly, label).toBe(0);
      const state = r.modelStateForTests as StampedeState;
      expect(state.breaker.probesInFlight, label).toBeGreaterThanOrEqual(0);
      expect(state.dependency.inFlight, label).toBeGreaterThanOrEqual(0);
    }
  });

  it("is deterministic for the same seed, settings and faults", () => {
    const a = run({ halfOpen: "bounded" });
    const b = run({ halfOpen: "bounded" });
    expect(a.record()).toEqual(b.record());
    expect(a.samples).toEqual(b.samples);
  });
});
