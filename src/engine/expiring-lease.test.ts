import { describe, expect, it } from "vitest";

import { getLab } from "../content/labs";
import { evaluateGoal } from "./goals";
import { expiringLeaseModel as model } from "./models/expiring-lease";
import { SimulationRun } from "./run";

const lab = getLab("expiring-claim")!;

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

describe("The Lease Expiration model", () => {
  it("keeps its invariants at every event", () => {
    const run = new SimulationRun(model, {
      seed: 7,
      durationMs: 120_000,
      controls: { ...lab.initialControls, pausesPerMinute: 6, skewA: -20 },
    });
    let lastToken = 0;
    while (run.step()) {
      const m = run.metrics();
      expect(m.token!).toBeGreaterThanOrEqual(lastToken); // tokens never go backwards
      expect(m.unsafe!).toBeLessThanOrEqual(m.accepted!);
      expect(m.handovers!).toBeLessThan(m.token! || 1);
      lastToken = m.token!;
    }
    expect(run.status).toBe("completed");
  });

  it("with fencing, no seed or setting produces an unsafe write", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const extras: Record<string, number | string>[] = [
        {},
        { skewA: -20 },
        { leaseTtl: 2, renewAt: "0.9" },
        { pausesPerMinute: 6 },
      ];
      for (const extra of extras) {
        const run = runLab({ fencing: "yes", ...extra }, seed);
        expect(
          run.metrics().unsafe,
          `seed ${seed} ${JSON.stringify(extra)}`,
        ).toBe(0);
      }
    }
  });

  it("without pauses or skew, one worker keeps the lease and does all the work", () => {
    const m = runLab({ pausesPerMinute: 0 }).metrics();
    expect(m).toMatchObject({
      token: 1,
      handovers: 0,
      unsafe: 0,
      productivity: 100,
    });
  });

  it("the documented outcomes hold for the lab's seed", () => {
    const defaults = runLab();
    expect(defaults.metrics().unsafe!).toBeGreaterThan(0);
    expect(outcomes(defaults)).toEqual(["not-met", "not-met"]);

    // The worker's own check runs before the pause, so it changes nothing.
    expect(runLab({ selfCheck: "no" }).metrics()).toEqual(defaults.metrics());

    const fenced = runLab({ fencing: "yes" });
    expect(fenced.metrics().fenced!).toBeGreaterThan(0);
    expect(outcomes(fenced)).toEqual(["met", "not-met"]);

    expect(outcomes(runLab({ fencing: "yes", leaseTtl: 4 }))).toEqual([
      "met",
      "met",
    ]);
    expect(outcomes(runLab({ fencing: "yes", leaseTtl: 30 }))).toEqual([
      "met",
      "not-met",
    ]);
  });

  it("a slow clock on A causes stale writes that fencing rejects", () => {
    const slow = runLab({ pausesPerMinute: 0, skewA: -20 }).metrics();
    expect(slow.unsafe!).toBeGreaterThan(0);
    const fenced = runLab({
      pausesPerMinute: 0,
      skewA: -20,
      fencing: "yes",
    }).metrics();
    expect(fenced.unsafe).toBe(0);
    expect(fenced.fenced!).toBeGreaterThan(0);
  });

  it("a fast clock on A makes it drop the lease it just took", () => {
    const m = runLab({ pausesPerMinute: 0, skewA: 30 }).metrics();
    expect(m.token!).toBeGreaterThan(5);
    expect(m.productivity).toBe(0);
  });
});
