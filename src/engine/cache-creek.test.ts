import { describe, expect, it } from "vitest";

import { getLab } from "../content/labs";
import { evaluateGoal } from "./goals";
import { cacheCreekModel as model } from "./models/cache-creek";
import { SimulationRun } from "./run";

const lab = getLab("cache-creek")!;

function runLab(
  controls: Record<string, number | string> = {},
  seed = lab.seed,
) {
  const run = new SimulationRun(model, {
    seed,
    durationMs: lab.durationMs,
    controls: { ...lab.initialControls, ...controls },
  });
  run.runToEnd();
  return run;
}

const outcomes = (run: SimulationRun) =>
  lab.goals.map((goal) => evaluateGoal(goal, run.metrics(), run.status));

describe("The Stampede at Cache Creek model", () => {
  it("keeps its invariants at every event", () => {
    const run = new SimulationRun(model, {
      seed: 9,
      durationMs: 40_000,
      controls: { ...lab.initialControls, requestRate: 400, poolSize: 30 },
    });
    while (run.step()) {
      const m = run.metrics();
      expect(m.dbActive!).toBeLessThanOrEqual(30); // never more than the pool
      expect(m.dbActive!).toBeGreaterThanOrEqual(0);
      expect(m.poolWaiting!).toBeGreaterThanOrEqual(0);
      expect(m.flaps!).toBeLessThanOrEqual(m.opens!);
    }
    expect(run.status).toBe("completed");
  });

  it("is healthy with no outage at moderate load", () => {
    const m = runLab({ outageSeconds: 0, requestRate: 150 }).metrics();
    expect(m).toMatchObject({
      failedAfterRecovery: 0,
      opens: 0,
      successRate: 100,
    });
  });

  it("serving stale values hides the recovery from clients on every seed", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const m = runLab({ serveStale: "yes" }, seed).metrics();
      expect(m.failedAfterRecovery, `seed ${seed}`).toBe(0);
      expect(m.stale!).toBeGreaterThan(0);
    }
  });

  it("the documented outcomes hold for the lab's seed", () => {
    const defaults = runLab();
    expect(outcomes(defaults)).toEqual(["not-met", "not-met"]);
    expect(defaults.metrics().flaps!).toBeGreaterThan(0);

    const bigPool = runLab({ poolSize: 100 }).metrics();
    expect(bigPool.failedAfterRecovery!).toBeGreaterThan(
      defaults.metrics().failedAfterRecovery!,
    );

    expect(outcomes(runLab({ poolSize: 10 }))).toEqual(["not-met", "not-met"]);

    const coalesced = runLab({ coalesce: "yes" });
    expect(coalesced.metrics().failedAfterRecovery!).toBeLessThan(
      defaults.metrics().failedAfterRecovery!,
    );
    expect(outcomes(coalesced)).toEqual(["not-met", "met"]);

    expect(outcomes(runLab({ serveStale: "yes" }))).toEqual(["met", "met"]);
  });
});
