import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getModel } from "../../engine/registry";
import { execute, type AssertionOutcome } from "../../engine/records/execute";
import { validateTopology } from "../../engine/topology";
import { ENGINE_VERSION } from "../../engine/version";
import type { Lab, LabScenario } from "../../schemas/lab";
import { labsByLesson } from "./index";

// The 7.4 pilot labs (ticket 90). Each pilot names a baseline, a failure and a
// mitigation scenario, and this file pins them to golden fixtures. Regenerate
// only for an intended change, with the owner's approval, and bump the lab's
// `version` when its runs change:
//   UPDATE_GOLDEN_TRACE=1 npx vitest run src/content/labs/pilots.test.ts

const PILOTS = ["phantom-post", "half-open-stampede", "posse-stays-together", "retry-stampede", "poisoned-dispatch", "silent-outpost"];

type ScenarioGolden = {
  traceHash: string;
  processedEvents: number;
  finalMetrics: Record<string, number | null>;
  assertions: Record<string, AssertionOutcome>;
};

type PilotGolden = {
  lab: string;
  labVersion: number;
  model: string;
  engine: string;
  seed: number;
  scenarios: Record<string, ScenarioGolden>;
};

const pilots = (): Lab[] => {
  const labs = Object.values(labsByLesson);
  return PILOTS.map((id) => {
    const lab = labs.find((candidate) => candidate.id === id);
    if (!lab) throw new Error(`pilot ${id} is not registered`);
    return lab;
  });
};

function runScenario(lab: Lab, scenario: LabScenario) {
  return execute(
    {
      model: lab.model,
      seed: lab.seed,
      durationMs: lab.durationMs,
      initialControls: { ...lab.initialControls, ...scenario.controls },
      faults: scenario.faults,
      commands: [],
    },
    { status: "completed", atOrdinal: 0 },
    lab.assertions,
  );
}

function golden(lab: Lab): PilotGolden {
  return {
    lab: lab.id,
    labVersion: lab.version,
    model: `${lab.model.id}@${lab.model.version}`,
    engine: ENGINE_VERSION,
    seed: lab.seed,
    scenarios: Object.fromEntries(
      lab.scenarios.map((scenario) => {
        const run = runScenario(lab, scenario);
        return [
          scenario.id,
          {
            traceHash: run.record.traceHash,
            processedEvents: run.record.processedEvents,
            finalMetrics: run.metrics,
            assertions: Object.fromEntries(run.assertions.map((result) => [result.id, result.outcome])),
          },
        ];
      }),
    ),
  };
}

describe.each(pilots().map((lab) => [lab.id, lab] as const))("pilot %s", (_id, lab) => {
  const model = getModel(lab.model.id, lab.model.version);

  it("has a baseline, a failure and a mitigation scenario", () => {
    const roles = lab.scenarios.map((scenario) => scenario.role);
    expect(new Set(roles)).toEqual(new Set(["baseline", "failure", "mitigation"]));
  });

  it("names only the model's own controls, faults, targets and metrics", () => {
    const controls = new Set(model.controls.map((control) => control.id));
    const metrics = new Set(model.metrics.map((metric) => metric.id));
    const faults = new Map((model.faultTypes ?? []).map((fault) => [fault.id, fault]));
    for (const key of Object.keys(lab.initialControls)) expect(controls, key).toContain(key);
    for (const fault of lab.initialFaults) expect(faults.get(fault.type)?.targets, `initial: ${fault.type}`).toContain(fault.target);
    for (const scenario of lab.scenarios) {
      for (const key of Object.keys(scenario.controls)) expect(controls, `${scenario.id}: ${key}`).toContain(key);
      for (const fault of scenario.faults) {
        expect(faults.get(fault.type)?.targets, `${scenario.id}: ${fault.type}`).toContain(fault.target);
      }
    }
    for (const metric of [...lab.highlights, ...lab.goals.map((g) => g.metric), ...lab.assertions.map((a) => a.metric)]) {
      expect(metrics, metric).toContain(metric);
    }
    expect(validateTopology(model)).toEqual([]);
  });

  it("states its assumptions and units", () => {
    for (const assertion of lab.assertions) expect(assertion.assumptions.length, assertion.id).toBeGreaterThan(0);
    // A unitless metric is a state code, and must say what its values mean.
    for (const metric of model.metrics) expect(metric.unit || metric.description, metric.id).toBeTruthy();
  });

  it("fails a check in the failure scenario and passes every check in the mitigation", () => {
    for (const scenario of lab.scenarios) {
      const outcomes = runScenario(lab, scenario).assertions.map((result) => result.outcome);
      if (scenario.role === "failure") expect(outcomes, scenario.id).toContain("failed");
      if (scenario.role === "mitigation") expect(outcomes.every((outcome) => outcome === "passed"), scenario.id).toBe(true);
      if (scenario.role === "baseline") expect(outcomes, scenario.id).not.toContain("failed");
    }
  });

  it("never passes a liveness or end-of-run check on a run cut short", () => {
    const liveness = lab.assertions.filter((assertion) => assertion.kind !== "safety");
    const mitigation = lab.scenarios.find((scenario) => scenario.role === "mitigation")!;
    const config = {
      model: lab.model,
      seed: lab.seed,
      durationMs: lab.durationMs,
      initialControls: { ...lab.initialControls, ...mitigation.controls },
      faults: mitigation.faults,
      commands: [],
    };
    const cut = execute(config, { status: "cancelled", atOrdinal: 5 }, liveness);
    for (const result of cut.assertions) expect(result.outcome, result.id).not.toBe("passed");
  });

  it("starts where at least one goal is missed, as every lab does", () => {
    const start = execute(
      { model: lab.model, seed: lab.seed, durationMs: lab.durationMs, initialControls: lab.initialControls, faults: lab.initialFaults, commands: [] },
      { status: "completed", atOrdinal: 0 },
    );
    const missed = lab.goals.filter((goal) => {
      const value = start.metrics[goal.metric];
      return value === null || value === undefined || (goal.comparison === "<=" ? value > goal.value : value < goal.value);
    });
    expect(missed.length).toBeGreaterThan(0);
  });

  it("matches its golden scenarios", () => {
    const path = resolve(`src/content/labs/__golden__/${lab.id}.json`);
    const actual = golden(lab);
    if (process.env.UPDATE_GOLDEN_TRACE) writeFileSync(path, `${JSON.stringify(actual, null, 2)}\n`);
    expect(actual).toEqual(JSON.parse(readFileSync(path, "utf8")) as PilotGolden);
  });

  it("is identical across repeated runs", () => {
    for (const scenario of lab.scenarios) {
      expect(runScenario(lab, scenario).record.traceHash).toBe(runScenario(lab, scenario).record.traceHash);
    }
  });
});
