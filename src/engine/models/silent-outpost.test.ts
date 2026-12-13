import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { randomStream } from "../random";
import { SimulationRun } from "../run";
import type { ScheduledEvent } from "../scheduler";
import { fakeContext } from "./model-testing";
import {
  API_MS,
  DEPENDENCIES,
  FALLBACK_TIMEOUT_MS,
  percentile,
  silentOutpostModel as model,
  THRESHOLD_MS,
} from "./silent-outpost";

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
  const last = () => of("spanDone").at(-1)!;
  const fire = (draft: (typeof harness.scheduled)[number]) =>
    handle(draft.type, draft.at, draft.payload as object);
  /** Run request `index` from `at` through every span. */
  const request = (index: number, at: number) => {
    handle("arrival", at, { request: index });
    while (t.state.inFlight.has(index))
      fire(
        of("spanDone")
          .filter((d) => (d.payload as { request: number }).request === index)
          .at(-1)!,
      );
  };
  const t = {
    ...harness,
    state,
    handle,
    of,
    last,
    fire,
    request,
    metrics: () => model.measure(state, harness.context.now),
  };
  return t;
}

describe("percentile (nearest-rank)", () => {
  it("takes the value at rank ⌈p/100 × n⌉: the lesson's hundred requests", () => {
    const latencies = [
      ...Array(90).fill(20),
      ...Array(5).fill(80),
      ...Array(4).fill(500),
      3_000,
    ];
    expect(percentile(latencies, 50)).toBe(20);
    expect(percentile(latencies, 95)).toBe(80);
    expect(percentile(latencies, 99)).toBe(500);
    expect(percentile(latencies, 100)).toBe(3_000);
    expect(percentile([], 99)).toBeNull();
  });
});

describe("silent-outpost transitions", () => {
  it("arrival: the API's own work starts; the next request is scheduled", () => {
    const t = setup({ requestRate: 50 });
    t.handle("arrival", 0, { request: 0 });
    expect(t.of("spanDone")).toEqual([
      expect.objectContaining({
        at: API_MS,
        payload: expect.objectContaining({ span: -1 }),
      }),
    ]);
    expect(t.of("arrival")).toEqual([
      expect.objectContaining({ at: 20, payload: { request: 1 } }),
    ]);
  });

  it("spanDone: each span calls the next dependency in turn, then the request finishes", () => {
    const t = setup();
    t.handle("arrival", 0, { request: 0 });
    for (const span of [0, 1, 2]) {
      t.fire(t.last());
      expect(t.last().payload).toMatchObject({ span });
    }
    t.fire(t.last());
    expect(t.state.inFlight.size).toBe(0);
    expect(t.metrics()).toMatchObject({
      requests: 1,
      goodPercent: 100,
      meanMs: 50,
      failed: 0,
    });
  });

  it("a failed call fails the request at once", () => {
    const t = setup();
    t.fault("errors", "auth", { percent: 100 });
    t.request(0, 0);
    expect(t.metrics()).toMatchObject({
      requests: 1,
      failed: 1,
      goodPercent: 0,
    });
    expect(t.of("spanDone")).toHaveLength(2); // API work, then auth: catalog and ledger never called
  });

  it("slow-tail: a call whose draw falls under the share takes the extra time", () => {
    const t = setup();
    t.fault("slow-tail", "ledger", { percent: 10, extraMs: 800 });
    t.draws["ledger-tail#0"] = 0.05;
    t.draws["ledger-tail#1"] = 0.5;
    t.request(0, 0);
    t.request(1, 1_000);
    expect(t.state.recent.map((entry) => entry.latencyMs)).toEqual([850, 50]);
    expect(t.metrics().goodPercent).toBe(50);
  });

  it("overlapping slow tails: chances combine, and a slow call takes the largest extra", () => {
    const t = setup();
    t.fault("slow-tail", "catalog", { percent: 50, extraMs: 300 });
    t.fault("slow-tail", "catalog", { percent: 50, extraMs: 900 });
    t.draws["catalog-tail#0"] = 0.7; // under 1 − 0.5 × 0.5 = 0.75
    t.request(0, 0);
    expect(t.state.recent[0].latencyMs).toBe(950);
  });

  it("timeout and fallback on the slow dependency cuts the call at 100 ms, answered degraded", () => {
    const t = setup({ mitigation: "fallback", mitigationTarget: "ledger" });
    t.fault("slow-tail", "ledger", { percent: 100, extraMs: 800 });
    t.request(0, 0);
    expect(t.state.recent[0].latencyMs).toBe(
      API_MS + 5 + 20 + FALLBACK_TIMEOUT_MS,
    );
    expect(t.metrics()).toMatchObject({
      degraded: 1,
      goodPercent: 100,
      failed: 0,
    });
  });

  it("a fallback cuts off an erroring call's slowness only, not a fast error", () => {
    const t = setup({ mitigation: "fallback", mitigationTarget: "auth" });
    t.fault("errors", "auth", { percent: 100 });
    t.request(0, 0);
    expect(t.metrics()).toMatchObject({ failed: 1, degraded: 0 });
  });

  it("fallback on another dependency, or more workers, leaves the slow call alone", () => {
    const wrong: ControlValues[] = [
      { mitigation: "fallback", mitigationTarget: "catalog" },
      { mitigation: "workers" },
    ];
    for (const controls of wrong) {
      const t = setup(controls);
      t.fault("slow-tail", "ledger", { percent: 100, extraMs: 800 });
      t.request(0, 0);
      expect(t.state.recent[0].latencyMs).toBe(850);
    }
  });

  it("the per-span breakdown appears only once traces are inspected", () => {
    const t = setup();
    t.fault("slow-tail", "ledger", { percent: 100, extraMs: 800 });
    t.request(0, 0);
    const traceIds = [
      "traceApiMs",
      "traceAuthMs",
      "traceCatalogMs",
      "traceLedgerMs",
    ];
    for (const id of traceIds) expect(t.metrics()[id]).toBeNull();
    model.applyControls(
      t.state,
      { ...t.state.controls, inspect: "traces" },
      t.context as never,
    );
    expect(traceIds.map((id) => t.metrics()[id])).toEqual([10, 5, 20, 815]);
  });

  it("burn rate: the bad share ÷ the 1% budget, over 5 s and 30 s of 1 s buckets", () => {
    const t = setup();
    t.fault("slow-tail", "ledger", { percent: 100, extraMs: 800 });
    t.request(0, 0); // bad, finishes at 0.85 s
    t.faults.length = 0;
    for (let i = 1; i <= 9; i++) t.request(i, 10_000 + i); // good, in second 10
    expect(t.metrics()).toMatchObject({ burnRateShort: 0, burnRateLong: 10 });
  });

  it("applying a mitigation starts the post-mitigation window; the same one again doesn't", () => {
    const t = setup();
    t.request(0, 0);
    t.context.now = 2_000;
    model.applyControls(
      t.state,
      {
        ...t.state.controls,
        mitigation: "fallback",
        mitigationTarget: "ledger",
      },
      t.context as never,
    );
    t.context.now = 3_000;
    model.applyControls(
      t.state,
      { ...t.state.controls, inspect: "traces" },
      t.context as never,
    );
    expect(t.metrics()).toMatchObject({
      mitigatedAtMs: 2_000,
      postGoodPercent: null,
      objectivesMet: null,
    });
    t.request(1, 4_000);
    expect(t.metrics()).toMatchObject({
      postP99Ms: 50,
      postGoodPercent: 100,
      objectivesMet: 1,
    });
    model.applyControls(
      t.state,
      { ...t.state.controls, mitigation: "none" },
      t.context as never,
    );
    expect(t.metrics()).toMatchObject({
      mitigatedAtMs: null,
      objectivesMet: null,
    });
  });

  it("a request already running when the mitigation starts isn't judged by it", () => {
    const t = setup();
    t.handle("arrival", 0, { request: 0 });
    t.context.now = 5;
    model.applyControls(
      t.state,
      { ...t.state.controls, mitigation: "workers" },
      t.context as never,
    );
    while (t.state.inFlight.size) t.fire(t.last());
    expect(t.metrics()).toMatchObject({ requests: 1, postGoodPercent: null });
  });

  it("the hidden cause is concealed and scheduled only: a learner can't inject it", () => {
    const tail = model.faultTypes!.find((type) => type.id === "slow-tail")!;
    expect(tail).toMatchObject({
      concealed: true,
      mutability: { scheduled: true, runtime: false },
    });
    const r = new SimulationRun(model, {
      seed: 1,
      durationMs: 1_000,
      controls: {},
      faults: [],
    });
    expect(() =>
      r.injectFault({
        id: "x",
        type: "slow-tail",
        target: "ledger",
        atMs: 0,
        durationMs: null,
        params: { percent: 3, extraMs: 800 },
      }),
    ).toThrow();
  });

  it("no metric names the slow dependency", () => {
    for (const metric of model.metrics) {
      if (metric.id.startsWith("trace")) continue; // one row per span, each named alike
      for (const dependency of DEPENDENCIES)
        expect(
          `${metric.label} ${metric.description}`.toLowerCase(),
        ).not.toContain(dependency);
    }
  });
});

describe("silent-outpost experiment", () => {
  const cause = (target: string, percent = 3, extraMs = 800): FaultPolicy[] => [
    {
      id: "cause",
      type: "slow-tail",
      target,
      atMs: 0,
      durationMs: null,
      params: { percent, extraMs },
    },
  ];

  /** Inspect and mitigate at 20 s, then run to 60 s. */
  function run(mitigation: ControlValues, faults: FaultPolicy[], seed = 4) {
    const r = new SimulationRun(model, {
      seed,
      durationMs: 60_000,
      controls: { inspect: "traces" },
      faults,
    });
    while (!r.finished && r.now < 20_000) r.advanceTo(20_000);
    const before = r.metrics();
    r.setControls({ ...r.currentControls, ...mitigation });
    r.runToEnd();
    return { r, before, after: r.metrics() };
  }

  it("a green average hides the tail: the mean is low while p99 breaks the objective", () => {
    const { before } = run({}, cause("ledger"));
    expect(Number(before.meanMs)).toBeLessThan(100);
    expect(Number(before.p95Ms)).toBeLessThan(100);
    expect(Number(before.p99Ms)).toBeGreaterThan(THRESHOLD_MS);
    expect(Number(before.burnRateLong)).toBeGreaterThan(1);
    expect(Number(before.traceLedgerMs)).toBeGreaterThan(THRESHOLD_MS); // what inspecting traces shows
  });

  it("the wrong mitigations (counterexample): objectives still missed after them", () => {
    const wrong: ControlValues[] = [
      { mitigation: "workers" },
      { mitigation: "fallback", mitigationTarget: "catalog" },
    ];
    for (const mitigation of wrong) {
      const { r, after } = run(mitigation, cause("ledger"));
      expect(r.status).toBe("completed");
      expect(after).toMatchObject({ mitigatedAtMs: 20_000, objectivesMet: 0 });
    }
  });

  it("timeout and fallback on the slow dependency (passing): objectives met over the whole window after it", () => {
    const { r, after } = run(
      { mitigation: "fallback", mitigationTarget: "ledger" },
      cause("ledger"),
    );
    expect(r.status).toBe("completed");
    expect(after).toMatchObject({ mitigatedAtMs: 20_000, objectivesMet: 1 });
    expect(Number(after.postP99Ms)).toBeLessThanOrEqual(THRESHOLD_MS);
    expect(Number(after.degraded)).toBeGreaterThan(0);
  });

  it("property: only a fallback on the hidden cause meets the objectives; the dashboard never shows spans", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const random = randomStream(seed, "outpost");
      const culprit = DEPENDENCIES[Math.floor(random() * 3)];
      const other = DEPENDENCIES.find((d) => d !== culprit)!;
      const faults = cause(
        culprit,
        2 + Math.floor(random() * 9),
        400 + 100 * Math.floor(random() * 30),
      );
      const label = `seed ${seed}: ${culprit} ${JSON.stringify(faults[0].params)}`;
      expect(
        run({ mitigation: "fallback", mitigationTarget: culprit }, faults, seed)
          .after.objectivesMet,
        label,
      ).toBe(1);
      expect(
        run({ mitigation: "fallback", mitigationTarget: other }, faults, seed)
          .after.objectivesMet,
        label,
      ).toBe(0);
      const dashboard = new SimulationRun(model, {
        seed,
        durationMs: 10_000,
        controls: {},
        faults,
      });
      dashboard.runToEnd();
      const m = dashboard.metrics();
      expect(
        [m.traceApiMs, m.traceAuthMs, m.traceCatalogMs, m.traceLedgerMs],
        label,
      ).toEqual([null, null, null, null]);
    }
  });

  it("horizon and budget: a 60 s run at the default rate finishes inside the event budget", () => {
    const r = new SimulationRun(model, {
      seed: 1,
      durationMs: 60_000,
      controls: {},
      faults: cause("ledger"),
    });
    r.runToEnd();
    expect(r.status).toBe("completed");
    expect(r.now).toBe(60_000);
  });

  it("is deterministic", () => {
    const a = run(
      { mitigation: "fallback", mitigationTarget: "ledger" },
      cause("ledger"),
    ).r;
    const b = run(
      { mitigation: "fallback", mitigationTarget: "ledger" },
      cause("ledger"),
    ).r;
    expect(a.record()).toEqual(b.record());
  });
});
