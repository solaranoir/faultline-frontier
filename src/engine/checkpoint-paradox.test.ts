import { describe, expect, it } from "vitest";

import { getLab } from "../content/labs";
import { evaluateGoal } from "./goals";
import { checkpointParadoxModel as model } from "./models/checkpoint-paradox";
import { SimulationRun } from "./run";

const lab = getLab("vanishing-checkpoint")!;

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

describe("The Checkpoint Paradox model", () => {
  it("keeps its invariants at every event", () => {
    const run = new SimulationRun(model, {
      seed: 3,
      durationMs: 30_000,
      controls: {
        ...lab.initialControls,
        workers: 4,
        crashesPerMinute: 6,
        mode: "before",
      },
    });
    let lastCheckpoint = 0;
    while (run.step()) {
      const m = run.metrics();
      expect(m.committed!).toBeGreaterThanOrEqual(lastCheckpoint); // never moves back
      expect(m.lag!).toBeGreaterThanOrEqual(0);
      lastCheckpoint = m.committed!;
    }
    expect(run.status).toBe("completed");
  });

  it("without crashes nothing is lost, repeated or replayed", () => {
    for (const mode of ["before", "after", "atomic"]) {
      const m = runLab({ crashesPerMinute: 0, workers: 2, mode }).metrics();
      expect(m, mode).toMatchObject({ lost: 0, duplicates: 0, replayed: 0 });
    }
  });

  it("an applied-events table never lets an effect repeat", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const mode of ["after", "atomic"]) {
        const m = runLab(
          { dedup: "yes", workers: 4, mode, crashesPerMinute: 6 },
          seed,
        ).metrics();
        expect(m.duplicates, `seed ${seed} ${mode}`).toBe(0);
      }
    }
  });

  it("contiguous commits never lose an event", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const mode of ["after", "atomic"]) {
        const m = runLab(
          { commitRule: "contiguous", workers: 4, mode, crashesPerMinute: 6 },
          seed,
        ).metrics();
        expect(m.lost, `seed ${seed} ${mode}`).toBe(0);
      }
    }
  });

  it("the documented outcomes hold for the lab's seed", () => {
    const defaults = runLab();
    expect(defaults.metrics().duplicates!).toBeGreaterThan(0);
    expect(outcomes(defaults)).toEqual(["met", "not-met", "not-met"]);

    const onRead = runLab({ mode: "before" }).metrics();
    expect(onRead.lost!).toBeGreaterThan(0);
    expect(onRead.duplicates).toBe(0);

    expect(outcomes(runLab({ mode: "atomic" }))).toEqual([
      "met",
      "met",
      "not-met",
    ]);
    expect(
      runLab({ workers: 4, dedup: "yes" }).metrics().lost!,
    ).toBeGreaterThan(0);
    expect(
      runLab({ workers: 4, mode: "atomic", commitRule: "contiguous" }).metrics()
        .duplicates!,
    ).toBeGreaterThan(0);

    for (const workers of [2, 4]) {
      expect(
        outcomes(runLab({ workers, commitRule: "contiguous", dedup: "yes" })),
      ).toEqual(["met", "met", "met"]);
    }
  });
});
