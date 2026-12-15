import { describe, expect, it } from "vitest";

import { getLab, labsByLesson } from "../../content/labs";
import { LabSchema, type Lab, type LabDefinition } from "../../schemas/lab";
import type { MetricSpec } from "../model";
import { getModel } from "../registry";
import { SimulationRun } from "../run";
import { LAB_LIMITS } from "../scheduler";
import { inputsOf } from "../telemetry/history";
import { compareRecords } from "./compare";
import { execute, judgeAssertions, type Termination } from "./execute";
import { buildRecord, exportRecord, importRecord, type LabRecord } from "./record";

/** A test-only Phantom POST lab with one assertion of each kind (the pilot's real lab is content, ticket 90). */
const definition: LabDefinition = {
  id: "phantom-post-test",
  lessonSlug: "duplicate-writes",
  title: "Phantom POST (test)",
  summary: "Test lab.",
  model: { id: "phantom-post", version: 1 },
  seed: 9,
  durationMs: 30_000,
  highlights: ["duplicateRows"],
  assertions: [
    { kind: "safety", id: "no-duplicates", description: "No key ever has two rows", metric: "duplicateRows", comparison: "<=", value: 0, assumptions: ["One key per logical operation"] },
    { kind: "liveness", id: "first-success", description: "Something succeeds within 5 s", metric: "succeeded", comparison: ">=", value: 1, withinMs: 5_000 },
    { kind: "performance", id: "few-gave-up", description: "At most 2 operations end unknown", metric: "gaveUp", comparison: "<=", value: 2, minEvents: 50 },
  ],
};
const lab: Lab = LabSchema.parse(definition);
const model = getModel("phantom-post", 1);

/** A finished run of the test lab, live, with a fault injected and a control change. */
function liveRun(controls: Record<string, number | string> = {}, options: { cancelAt?: number; durationMs?: number } = {}) {
  const run = new SimulationRun(model, { seed: lab.seed, durationMs: options.durationMs ?? lab.durationMs, controls: { ...lab.initialControls, ...controls } });
  run.advanceTo(3_000);
  run.injectFault({ id: "loss", type: "response-loss", target: "response-path", atMs: run.now, durationMs: 10_000, params: { percent: 60 } });
  run.advanceTo(12_000);
  run.setControls({ retryBudget: 3 });
  if (options.cancelAt !== undefined) {
    while (run.scheduler.processed < options.cancelAt) run.step();
    run.cancel();
  } else run.runToEnd();
  return run;
}

const terminationOf = (run: SimulationRun): Termination => ({ status: run.record().status, atOrdinal: run.record().processedEvents });

function recordOf(run: SimulationRun, forLab = lab): LabRecord {
  const termination = terminationOf(run);
  return buildRecord(forLab, execute(inputsOf(run.record()), termination, forLab.assertions), termination);
}

const outcome = (record: LabRecord, id: string) => record.results.assertions.find((a) => a.id === id)!;

describe("re-execution (P4-07-09)", () => {
  it("gives every lab's live run back exactly, including mid-run changes", () => {
    for (const each of Object.values(labsByLesson)) {
      const run = new SimulationRun(getModel(each.model.id, each.model.version), { seed: each.seed, durationMs: each.durationMs, controls: each.initialControls });
      run.advanceTo(each.durationMs / 3);
      const spec = getModel(each.model.id, each.model.version).controls.find((c) => c.kind === "range")!;
      if (spec.kind === "range") run.setControls({ [spec.id]: spec.max });
      run.runToEnd();
      const again = execute(inputsOf(run.record()), terminationOf(run));
      expect(again.record, each.id).toEqual(run.record());
      expect(again.samples, each.id).toEqual(run.samples);
      expect(again.metrics, each.id).toEqual(run.metrics());
    }
  });

  it("stops a cancelled run where it was cancelled", () => {
    const run = liveRun({}, { cancelAt: 60 });
    const again = execute(inputsOf(run.record()), terminationOf(run));
    expect(again.record).toEqual(run.record());
    expect(again.record.status).toBe("cancelled");
  });

  it("refuses commands after the run ended", () => {
    const run = liveRun({}, { cancelAt: 20 });
    const inputs = inputsOf(run.record());
    expect(() => execute({ ...inputs, commands: [...inputs.commands, { atMs: 29_000, ordinal: 999, controls: {} }] }, terminationOf(run))).toThrow(/after the run ended/);
  });
});

describe("assertions: four outcomes with evidence (P4-07-01 to -03)", () => {
  it("safety fails on an observed counterexample and cites its event", () => {
    const record = recordOf(liveRun({ protection: "none" }));
    const result = outcome(record, "no-duplicates");
    expect(result.outcome).toBe("failed");
    expect(result.detail).toMatch(/^Counterexample: duplicateRows was 1 after event \d+/);
    expect(result.evidence[0]).toMatch(/^e\d+$/);
    expect(result.assumptions).toEqual(["One key per logical operation"]);
  });

  it("safety passes only over the observed run, and says so", () => {
    const result = outcome(recordOf(liveRun({ protection: "unique-key" })), "no-duplicates");
    expect(result.outcome).toBe("passed");
    expect(result.detail).toMatch(/held after all \d+ events observed\. That covers this run only\./);
  });

  it("liveness passes at the event it came true, and fails past its deadline", () => {
    const passed = outcome(recordOf(liveRun()), "first-success");
    expect(passed.outcome).toBe("passed");
    expect(passed.evidence).toHaveLength(1);

    const strict = LabSchema.parse({ ...definition, assertions: [{ ...definition.assertions![1], id: "many", value: 1_000 }] });
    const failed = outcome(recordOf(liveRun(), strict), "many");
    expect(failed.outcome).toBe("failed");
    expect(failed.detail).toBe("succeeded >= 1000 never held by 5000 ms.");
  });

  it("performance is judged at the end of a completed run with enough events", () => {
    const record = recordOf(liveRun({ protection: "unique-key" }));
    expect(["passed", "failed"]).toContain(outcome(record, "few-gave-up").outcome);
    const picky = LabSchema.parse({ ...definition, assertions: [{ ...definition.assertions![2], id: "picky", minEvents: 1_000_000 }] });
    expect(outcome(recordOf(liveRun(), picky), "picky").outcome).toBe("inconclusive");
  });

  it("a run stopped early leaves unobserved assertions inconclusive", () => {
    const record = recordOf(liveRun({ protection: "unique-key" }, { cancelAt: 30 }));
    expect(outcome(record, "no-duplicates").outcome).toBe("inconclusive");
    expect(outcome(record, "few-gave-up").outcome).toBe("inconclusive");
  });

  it("budget exhaustion makes unobserved assertions inconclusive", () => {
    const outpost = labsByLesson["overloaded-outpost"];
    const long = LabSchema.parse({
      ...outpost,
      durationMs: 600_000,
      assertions: [{ kind: "performance", id: "fast", description: "p99 under 500 ms", metric: "p99", comparison: "<=", value: 500 }],
    });
    const run = new SimulationRun(getModel(outpost.model.id, outpost.model.version), { seed: outpost.seed, durationMs: 600_000, controls: outpost.initialControls });
    run.runToEnd();
    expect(run.record().status).toBe("budget-exhausted");
    const result = outcome(recordOf(run, long), "fast");
    expect(result.outcome).toBe("inconclusive");
    expect(result.detail).toMatch(/stopped early \(budget-exhausted\)/);
  });

  it("nothing run is not-evaluated", () => {
    const run = liveRun({}, { cancelAt: 0 });
    const inputs = { ...inputsOf(run.record()), commands: [] };
    const results = execute(inputs, { status: "cancelled", atOrdinal: 0 }, lab.assertions).assertions;
    expect(results.map((r) => r.outcome)).toEqual(["not-evaluated", "not-evaluated", "not-evaluated"]);
  });
});

describe("export and import (P4-07-07 to -09)", () => {
  const record = recordOf(liveRun());
  const text = exportRecord(record);

  it("round trips: import re-executes and reproduces identical results", () => {
    const imported = importRecord(text, lab);
    expect(imported).toEqual({ ok: true, record, mismatches: [] });
  });

  it("keeps inputs apart from derived results", () => {
    expect(Object.keys(record.inputs)).toEqual(["seed", "durationMs", "initialControls", "faults", "commands", "termination"]);
    expect(Object.keys(record.results)).toEqual(["status", "processedEvents", "traceHash", "finalMetrics", "samples", "assertions"]);
  });

  it("ignores a tampered verdict in favour of re-execution", () => {
    const tampered = JSON.parse(text) as LabRecord;
    const safety = tampered.results.assertions.find((a) => a.id === "no-duplicates")!;
    expect(safety.outcome).toBe("failed");
    safety.outcome = "passed";
    tampered.results.traceHash = "00000000";
    const imported = importRecord(JSON.stringify(tampered), lab);
    if (!imported.ok) throw new Error(imported.error);
    expect(imported.record.results.assertions.find((a) => a.id === "no-duplicates")!.outcome).toBe("failed");
    expect(imported.record.results.traceHash).toBe(record.results.traceHash);
    expect(imported.mismatches).toEqual([
      `trace: the file says 00000000, re-execution gives ${record.results.traceHash}`,
      "assertion no-duplicates: the file says passed, re-execution gives failed",
    ]);
  });

  const reject = (value: unknown) => {
    const result = importRecord(typeof value === "string" ? value : JSON.stringify(value), lab);
    if (result.ok) throw new Error("expected a rejection");
    return result.error;
  };
  const withChange = (change: (copy: LabRecord) => void) => {
    const copy = JSON.parse(text) as LabRecord;
    change(copy);
    return copy;
  };

  it("rejects oversized, deeply nested and malformed files, each with a clear message", () => {
    expect(reject("x".repeat(LAB_LIMITS.maxImportBytes + 1))).toBe("The file is 10.0 MB; the limit is 10 MB.");
    let nested: unknown = 1;
    for (let i = 0; i < 40; i++) nested = [nested];
    expect(reject(nested)).toBe("The file is too complex to be a lab record: it's nested deeper than 12 levels.");
    expect(reject(new Array(20_001).fill(0))).toBe("The file is too complex to be a lab record: a list has more than 20000 items.");
    expect(reject("{not json")).toBe("The file isn't valid JSON.");
    expect(reject({ hello: "world" })).toMatch(/^The file isn't a lab record: /);
    expect(reject(withChange((copy) => Object.assign(copy, { extra: true })))).toMatch(/^The file isn't a lab record: the top level: Unrecognized key/);
  });

  it("rejects incompatible versions, other labs and unregistered models, without converting", () => {
    expect(reject(withChange((copy) => (copy.schemaVersion = 2)))).toBe("The record uses format version 2; this lab reads version 1. Records aren't converted between versions.");
    expect(reject(withChange((copy) => (copy.engineVersion = "7.3.0")))).toMatch(/^The record comes from engine 7\.3\.0; this is engine 7\.4\.0/);
    expect(reject(withChange((copy) => (copy.lab.id = "cache-creek-lab")))).toBe("The record is from another lab (cache-creek-lab), not phantom-post-test.");
    expect(reject(withChange((copy) => (copy.lab.version = 2)))).toBe("The record is from version 2 of this lab; this is version 1.");
    expect(reject(withChange((copy) => (copy.model = { id: "phantom-post", version: 9 })))).toBe("The record's model, phantom-post@9, isn't registered here.");
    expect(reject(withChange((copy) => (copy.randomAlgorithm = "other/1")))).toMatch(/^The record uses random numbers from other\/1/);
  });

  it("rejects illegal commands", () => {
    expect(reject(withChange((copy) => copy.inputs.commands.reverse()))).toBe("Command 2 comes before command 1: commands must be in the order they were applied.");
    expect(reject(withChange((copy) => (copy.inputs.initialControls.retryBudget = 99)))).toBe("The record's inputs can't be replayed: invalid value for retryBudget: 99.");
    expect(reject(withChange((copy) => (copy.inputs.termination.status = "running")))).toBe("The record's run didn't end (running); only finished runs can be imported.");
  });
});

describe("comparison (P4-07-04 to -06)", () => {
  const specs: MetricSpec[] = model.metrics;
  const baseline = recordOf(liveRun({ protection: "none" }));
  const current = recordOf(liveRun({ protection: "unique-key" }));

  it("diffs the settings and gives deltas in the model's units", () => {
    const comparison = compareRecords(baseline, current, specs, model.controls);
    expect(comparison.comparable).toBe(true);
    expect(comparison.warnings).toEqual([]);
    expect(comparison.controls).toEqual([{ id: "protection", label: expect.any(String), baseline: "none", current: "unique-key" }]);
    const duplicates = comparison.metrics.find((m) => m.id === "duplicateRows")!;
    expect(duplicates.baseline).toBeGreaterThan(0);
    expect(duplicates.current).toBe(0);
    expect(duplicates.change).toBe(-duplicates.baseline!);
    expect(duplicates.relative).toBe(-1);
  });

  it("gives no relative change from a zero baseline, and no change without data", () => {
    const comparison = compareRecords(current, baseline, specs, model.controls);
    const duplicates = comparison.metrics.find((m) => m.id === "duplicateRows")!;
    expect(duplicates.baseline).toBe(0);
    expect(duplicates.relative).toBeNull();
    const noData = compareRecords(baseline, { ...current, results: { ...current.results, finalMetrics: { ...current.results.finalMetrics, succeeded: null } } }, specs, model.controls);
    expect(noData.metrics.find((m) => m.id === "succeeded")!.change).toBeNull();
  });

  it("warns on a different workload, and refuses different models or engines", () => {
    const otherSeed = { ...current, inputs: { ...current.inputs, seed: 10 } };
    expect(compareRecords(baseline, otherSeed, specs, model.controls).warnings[0]).toMatch(/^Different seeds \(9 and 10\)/);
    const stopped = { ...current, results: { ...current.results, status: "budget-exhausted" as const } };
    expect(compareRecords(baseline, stopped, specs, model.controls).warnings).toEqual(["The current run didn't finish (budget-exhausted): its readings cover only what ran."]);
    const otherModel = { ...current, model: { id: "service-call", version: 1 } };
    expect(compareRecords(baseline, otherModel, specs, model.controls)).toMatchObject({ comparable: false, metrics: [] });
    const otherEngine = { ...current, engineVersion: "9.9.9" };
    expect(compareRecords(baseline, otherEngine, specs, model.controls).comparable).toBe(false);
  });
});

describe("end-of-run checks alone (ticket 90)", () => {
  // Runs the slow per-event path on purpose, so it uses a shorter run and a longer timeout.
  it("judge the same with or without per-event readings", { timeout: 30_000 }, () => {
    const lab = getLab("green-dashboard")!;
    const scenario = lab.scenarios.find((candidate) => candidate.id === "more-workers")!;
    const inputs = {
      model: lab.model,
      seed: lab.seed,
      durationMs: 20_000,
      initialControls: { ...lab.initialControls, ...scenario.controls },
      faults: scenario.faults,
      commands: [],
    };
    const done = { status: "completed" as const, atOrdinal: 0 };
    const alone = execute(inputs, done, lab.assertions);
    const safety = { kind: "safety" as const, id: "always", description: "Always", metric: "requests", comparison: ">=" as const, value: 0, assumptions: [] };
    const mixed = execute(inputs, done, [...lab.assertions, safety]);
    expect(alone.assertions.map((result) => [result.id, result.outcome, result.detail])).toEqual(
      mixed.assertions.slice(0, lab.assertions.length).map((result) => [result.id, result.outcome, result.detail]),
    );
    expect(alone.record.traceHash).toBe(mixed.record.traceHash);
  });
});

describe("judgeAssertions (decision issue 372)", () => {
  const lab = getLab("recovery-stampede")!;
  const finished = () => {
    const run = new SimulationRun(getModel(lab.model.id, lab.model.version), { seed: lab.seed, durationMs: lab.durationMs, controls: lab.initialControls, faults: lab.initialFaults });
    while (run.step());
    return run.record();
  };

  it("gives every assertion's outcome by id, the same as the records panel", () => {
    const record = finished();
    const panel = execute(inputsOf(record), { status: record.status, atOrdinal: record.processedEvents }, lab.assertions).assertions;
    expect(judgeAssertions(record, lab.assertions)).toEqual(Object.fromEntries(panel.map((a) => [a.id, a.outcome])));
    expect(Object.keys(judgeAssertions(record, lab.assertions)!)).toEqual(lab.assertions.map((a) => a.id));
  });

  it("claims nothing for a lab without assertions, or a run that can't be re-executed", () => {
    const record = finished();
    expect(judgeAssertions(record, [])).toBeUndefined();
    const broken = { ...record, commands: [{ atMs: 0, ordinal: record.processedEvents + 5, controls: {} }] };
    expect(judgeAssertions(broken, lab.assertions)).toBeUndefined();
  });
});
