import { describe, expect, it } from "vitest";

import { getLab, labsByLesson } from "../content/labs";
import { getLearningModule } from "../content/registry";
import { LabSchema } from "../schemas/lab";
import { evaluateGoal } from "./goals";
import { validateControls } from "./model";
import { overloadedOutpostModel as model } from "./models/overloaded-outpost";
import { randomStream } from "./random";
import { getModel } from "./registry";
import { SimulationRun } from "./run";
import { BudgetExceeded, DEFAULT_BUDGETS, Scheduler } from "./scheduler";

const lab = getLab("overloaded-outpost")!;

function runLab(controls: Record<string, number | string> = {}, seed = lab.seed) {
  const run = new SimulationRun(model, {
    seed,
    durationMs: lab.durationMs,
    controls: { ...lab.initialControls, ...controls },
  });
  run.runToEnd();
  return run;
}

describe("Scheduler", () => {
  it("orders by time, then priority, then insertion", () => {
    const scheduler = new Scheduler();
    scheduler.schedule({ at: 5, priority: 30, type: "c", payload: null });
    scheduler.schedule({ at: 5, priority: 10, type: "b", payload: null });
    scheduler.schedule({ at: 1, priority: 90, type: "a", payload: null });
    scheduler.schedule({ at: 5, priority: 30, type: "d", payload: null });

    const order = [];
    let event;
    while ((event = scheduler.next())) order.push(event.type);
    expect(order).toEqual(["a", "b", "c", "d"]);
  });

  it("rejects events in the past or out of priority order", () => {
    const scheduler = new Scheduler();
    scheduler.schedule({ at: 10, priority: 20, type: "x", payload: null });
    scheduler.next();
    expect(() => scheduler.schedule({ at: 9, priority: 0, type: "y", payload: null })).toThrow();
    expect(() => scheduler.schedule({ at: 10, priority: 10, type: "y", payload: null })).toThrow();
    expect(() => scheduler.schedule({ at: 10.5, priority: 30, type: "y", payload: null })).toThrow();
    expect(() => scheduler.schedule({ at: 10, priority: 20, type: "y", payload: null })).not.toThrow();
  });

  it("enforces the pending-event budget", () => {
    const scheduler = new Scheduler({ ...DEFAULT_BUDGETS, maxPendingEvents: 2 });
    scheduler.schedule({ at: 1, priority: 0, type: "x", payload: null });
    scheduler.schedule({ at: 2, priority: 0, type: "x", payload: null });
    expect(() => scheduler.schedule({ at: 3, priority: 0, type: "x", payload: null })).toThrow(
      BudgetExceeded
    );
  });
});

describe("random streams", () => {
  it("repeat for the same seed and name, and differ by name", () => {
    const a = randomStream(7, "arrivals");
    const b = randomStream(7, "arrivals");
    const c = randomStream(7, "service");
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
    expect(first.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});

describe("controls", () => {
  it("fills defaults and rejects unknown, out-of-range and off-step values", () => {
    expect(validateControls(model.controls)).toMatchObject({ requestRate: 20, workers: 6 });
    expect(() => validateControls(model.controls, { bogus: 1 })).toThrow(/unknown control/);
    expect(() => validateControls(model.controls, { workers: 13 })).toThrow();
    expect(() => validateControls(model.controls, { requestRate: 7 })).toThrow();
    expect(() => validateControls(model.controls, { retryPolicy: "forever" })).toThrow();
  });
});

describe("SimulationRun", () => {
  it("is deterministic for the same seed and controls", () => {
    const a = runLab();
    const b = runLab();
    expect(a.record().traceHash).toBe(b.record().traceHash);
    expect(a.samples).toEqual(b.samples);
    expect(runLab({}, lab.seed + 1).record().traceHash).not.toBe(a.record().traceHash);
  });

  it("records mid-run control changes and replays them identically", () => {
    function withChange() {
      const run = new SimulationRun(model, {
        seed: lab.seed,
        durationMs: lab.durationMs,
        controls: lab.initialControls,
      });
      run.advanceTo(10_000, 100_000);
      run.setControls({ workers: 10 });
      run.runToEnd();
      return run;
    }
    const a = withChange();
    const b = withChange();
    expect(a.commands).toHaveLength(1);
    expect(a.commands[0]).toMatchObject({ atMs: 10_000, controls: { workers: 10 } });
    expect(a.record().traceHash).toBe(b.record().traceHash);
    expect(a.record().traceHash).not.toBe(runLab().record().traceHash);
  });

  it("samples metrics every virtual second, from events", () => {
    const run = runLab();
    expect(run.samples.map((s) => s.atMs).slice(0, 3)).toEqual([0, 1_000, 2_000]);
    expect(run.samples.at(-1)!.atMs).toBe(lab.durationMs);
    expect(run.samples[0].metrics.p99).toBeNull(); // no data, not zero
  });

  it("stops explicitly when a budget is exhausted", () => {
    const run = new SimulationRun(model, {
      seed: 1,
      durationMs: 40_000,
      controls: { requestRate: 60 },
      budgets: { ...DEFAULT_BUDGETS, maxProcessedEvents: 500 },
    });
    run.runToEnd();
    expect(run.status).toBe("budget-exhausted");
    expect(run.error).toMatch(/maxProcessedEvents/);
  });

  it("rejects control changes after the run finishes", () => {
    const run = runLab();
    expect(() => run.setControls({ workers: 2 })).toThrow();
  });
});

describe("The Overloaded Outpost model", () => {
  it("keeps its invariants at every event", () => {
    const run = new SimulationRun(model, {
      seed: 3,
      durationMs: 20_000,
      controls: { requestRate: 60, workers: 4, queueCapacity: 30, retryPolicy: "immediate" },
    });
    while (run.step()) {
      const m = run.metrics();
      expect(m.queueDepth!).toBeLessThanOrEqual(30);
      expect(m.activeWorkers!).toBeLessThanOrEqual(4);
      expect(m.activeWorkers!).toBeGreaterThanOrEqual(0);
    }
    expect(run.status).toBe("completed");
  });

  it("collapses at the lab defaults and recovers with enough workers", () => {
    const overloaded = runLab();
    const healthy = runLab({ workers: 9 });

    const outcomes = (run: SimulationRun) =>
      lab.goals.map((goal) => evaluateGoal(goal, run.metrics(), run.status));

    expect(outcomes(overloaded)).not.toContain("met");
    expect(overloaded.metrics().wasted!).toBeGreaterThan(0);
    expect(outcomes(healthy)).toEqual(["met", "met"]);
  });

  it("a small queue trades slow timeouts for fast rejections", () => {
    const big = runLab().metrics();
    const small = runLab({ queueCapacity: 10 }).metrics();
    expect(small.timedOut!).toBeLessThan(big.timedOut!);
    expect(small.successRate!).toBeGreaterThan(big.successRate!);
    expect(small.p99).not.toBeNull();
  });

  it("skipping work that cannot finish in time cuts wasted work", () => {
    const wasteful = runLab().metrics();
    const skipping = runLab({ dropExpired: "yes" }).metrics();
    expect(skipping.dropped!).toBeGreaterThan(0);
    expect(skipping.wasted!).toBeLessThan(wasteful.wasted! / 4);
    expect(skipping.succeeded!).toBeGreaterThan(wasteful.succeeded!);
  });
});

describe("labs", () => {
  it("are valid, belong to existing lessons and use registered models", () => {
    for (const [slug, definition] of Object.entries(labsByLesson)) {
      expect(LabSchema.parse(definition)).toEqual(definition);
      expect(getLearningModule(slug), slug).toBeDefined();
      const labModel = getModel(definition.model.id, definition.model.version);
      expect(() => validateControls(labModel.controls, definition.initialControls)).not.toThrow();
      const metricIds = labModel.metrics.map((m) => m.id);
      for (const goal of definition.goals) expect(metricIds).toContain(goal.metric);
      for (const id of definition.highlights) expect(metricIds).toContain(id);
    }
  });

  it("are deterministic for their own seed and settings", () => {
    for (const definition of Object.values(labsByLesson)) {
      const labModel = getModel(definition.model.id, definition.model.version);
      const hash = () => {
        const run = new SimulationRun(labModel, {
          seed: definition.seed,
          durationMs: definition.durationMs,
          controls: definition.initialControls,
        });
        run.runToEnd();
        expect(run.status, definition.id).toBe("completed");
        return run.record().traceHash;
      };
      expect(hash()).toBe(hash());
    }
  });

  it("reject unknown models, versions and fields", () => {
    expect(() => getModel("overloaded-outpost", 2)).toThrow(/unknown simulation model/);
    expect(() => getModel("phantom-post", 2)).toThrow(/unknown simulation model/);
    expect(() => getModel("service-call", 0)).toThrow(/unknown simulation model/);
    expect(() => getModel("no-such-model", 1)).toThrow(/unknown simulation model/);
    expect(getModel("phantom-post", 1).id).toBe("phantom-post");
    expect(getModel("half-open-stampede", 1).id).toBe("half-open-stampede");
    for (const id of ["posse-stays-together", "retry-stampede", "poisoned-dispatch", "silent-outpost"]) expect(getModel(id, 1).id).toBe(id);
    expect(() => getModel("half-open-stampede", 2)).toThrow(/unknown simulation model/);
    expect(() => LabSchema.parse({ ...lab, script: "alert(1)" })).toThrow();
  });

  it("judge goals as no-data or not-evaluated rather than passing", () => {
    const goal = lab.goals[0];
    expect(evaluateGoal(goal, { p99: null }, "completed")).toBe("no-data");
    expect(evaluateGoal(goal, { p99: 100 }, "budget-exhausted")).toBe("not-evaluated");
  });
});
