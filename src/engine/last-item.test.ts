import { describe, expect, it } from "vitest";

import { getLab } from "../content/labs";
import { evaluateGoal } from "./goals";
import { INITIAL_STOCK, lastItemModel as model } from "./models/last-item";
import { SimulationRun } from "./run";

const lab = getLab("last-item")!;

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

const SAFE = {
  reservation: "conditional",
  compensation: "durable",
  idempotencyKey: "yes",
};

describe("The Last Item model", () => {
  it("keeps its invariants at every event", () => {
    const run = new SimulationRun(model, {
      seed: 2,
      durationMs: 30_000,
      controls: {
        ...lab.initialControls,
        ...SAFE,
        servers: 4,
        paymentFailure: 50,
        releaseFailure: 50,
      },
    });
    while (run.step()) {
      const m = run.metrics();
      expect(m.stock!).toBeGreaterThanOrEqual(0);
      expect(m.stock!).toBeLessThanOrEqual(INITIAL_STOCK);
      expect(m.oversold).toBe(0);
    }
    expect(run.status).toBe("completed");
  });

  it("the conditional update never oversells, on any number of servers", () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const servers of [1, 4]) {
        const m = runLab(
          { reservation: "conditional", servers },
          seed,
        ).metrics();
        expect(m.oversold, `seed ${seed}, ${servers} servers`).toBe(0);
      }
    }
  });

  it("the safe configuration meets every goal on every seed", () => {
    for (let seed = 1; seed <= 30; seed++) {
      expect(outcomes(runLab(SAFE, seed)), `seed ${seed}`).toEqual([
        "met",
        "met",
        "met",
        "met",
      ]);
    }
  });

  it("the documented outcomes hold for the lab's seed", () => {
    const defaults = runLab().metrics();
    expect(defaults.oversold!).toBeGreaterThan(0);
    expect(defaults.duplicates!).toBeGreaterThan(0);
    expect(defaults.stranded!).toBeGreaterThan(0);

    const oneServerLock = runLab({ reservation: "lock", servers: 1 }).metrics();
    expect(oneServerLock.oversold).toBe(0);
    expect(oneServerLock.sold!).toBeLessThan(INITIAL_STOCK);
    expect(
      runLab({ reservation: "lock", servers: 2 }).metrics().oversold!,
    ).toBeGreaterThan(0);

    const conditional = runLab({ reservation: "conditional" }).metrics();
    expect(conditional).toMatchObject({ oversold: 0 });
    expect(conditional.stranded!).toBeGreaterThan(0);

    const durable = runLab({
      reservation: "conditional",
      compensation: "durable",
    }).metrics();
    expect(durable.stranded).toBe(0);
    expect(durable.duplicates!).toBeGreaterThan(0);

    expect(outcomes(runLab(SAFE))).toEqual(["met", "met", "met", "met"]);
  });
});
