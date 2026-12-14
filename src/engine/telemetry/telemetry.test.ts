import { describe, expect, it } from "vitest";

import { labsByLesson } from "../../content/labs";
import { getModel } from "../registry";
import { SimulationRun } from "../run";
import { randomStream } from "../random";
import { inputsOf, RunHistory } from "./history";
import { metricEvidence } from "./evidence";
import { checkObservation } from "./observations";

const labs = Object.values(labsByLesson);

function liveRun(labIndex: number, options: { captureLog?: boolean } = {}) {
  const lab = labs[labIndex];
  return new SimulationRun(getModel(lab.model.id, lab.model.version), {
    seed: lab.seed,
    durationMs: lab.durationMs,
    controls: lab.initialControls,
    ...options,
  });
}

/** A Phantom POST run with a fault injected mid-run and a control change. */
function phantomRun(seed: number) {
  const run = new SimulationRun(getModel("phantom-post", 1), { seed, durationMs: 30_000 });
  run.advanceTo(4_000);
  run.injectFault({ id: "loss", type: "response-loss", target: "response-path", atMs: run.now, durationMs: 8_000, params: { percent: 50 } });
  run.advanceTo(9_000);
  run.setControls({ retryBudget: 1 });
  run.runToEnd();
  return run;
}

describe("causal event log (P4-05-01, P4-05-04)", () => {
  it("never changes a run: same record, samples and hash with or without it", () => {
    labs.forEach((_, index) => {
      const plain = liveRun(index);
      plain.runToEnd();
      const logged = liveRun(index, { captureLog: true });
      logged.runToEnd();
      expect(logged.record()).toEqual(plain.record());
      expect(logged.samples).toEqual(plain.samples);
      expect(logged.log).toHaveLength(plain.record().processedEvents);
      expect(plain.log).toEqual([]);
    });
  });

  it("links each event to an earlier cause, and each chain to its trace's first event", () => {
    const run = new SimulationRun(getModel("phantom-post", 1), { seed: 3, durationMs: 30_000, captureLog: true });
    run.injectFault({ id: "loss", type: "response-loss", target: "response-path", atMs: 0, durationMs: null, params: { percent: 50 } });
    run.runToEnd();
    const byId = new Map(run.log.map((entry) => [entry.id, entry]));
    let chains = 0;
    for (const entry of run.log) {
      if (entry.causeId === null) {
        expect(entry.traceId).toBe(entry.id);
        continue;
      }
      const cause = byId.get(entry.causeId)!;
      expect(cause.ordinal).toBeLessThan(entry.ordinal);
      expect(entry.traceId).toBe(cause.traceId);
      chains++;
    }
    expect(chains).toBeGreaterThan(100);
    // A retried operation is one trace: its attempts and responses share the operation's trace id.
    const traces = new Map<string, Set<string>>();
    for (const entry of run.log) traces.set(entry.traceId, (traces.get(entry.traceId) ?? new Set()).add(entry.type));
    expect([...traces.values()].some((types) => types.size >= 3)).toBe(true);
  });
});

describe("state history and the timeline cursor (P4-05-05 to -08)", () => {
  it("property: replay reproduces a direct run at any ordinal, forward and back (30 seeds)", () => {
    const random = randomStream(104, "telemetry-property");
    for (let trial = 0; trial < 30; trial++) {
      const seed = Math.floor(random() * 10_000);
      const live = phantomRun(seed);
      const record = live.record();
      const history = new RunHistory(inputsOf(record));
      const ordinals = Array.from({ length: 6 }, () => Math.floor(random() * record.processedEvents));
      for (const ordinal of ordinals) {
        const view = history.at(ordinal);
        const direct = new SimulationRun(getModel("phantom-post", 1), { seed, durationMs: 30_000 });
        let next = 0;
        for (;;) {
          while (next < record.commands.length && record.commands[next].ordinal === direct.scheduler.processed) {
            const command = record.commands[next++];
            if ("fault" in command) direct.injectFault(command.fault);
            else direct.setControls(command.controls);
          }
          if (direct.scheduler.processed >= ordinal) break;
          direct.step();
        }
        const failure = `seed ${seed}, ordinal ${ordinal}`;
        expect(view.ordinal, failure).toBe(ordinal);
        expect(view.nowMs, failure).toBe(direct.now);
        expect(view.metrics, failure).toEqual(direct.metrics());
        expect(view.pendingEvents, failure).toBe(direct.scheduler.pending);
        expect(view.samples, failure).toEqual(direct.samples);
        expect(view.faults, failure).toEqual(direct.currentFaults());
      }
    }
  });

  it("replaying to the end gives the live run's record", () => {
    const live = phantomRun(11);
    const history = new RunHistory(inputsOf(live.record()));
    const end = history.at(live.record().processedEvents);
    expect(end.metrics).toEqual(live.metrics());
    expect(end.nowMs).toBe(live.now);
  });

  it("inspecting never changes the live run, which carries on exactly as if never inspected", () => {
    const lab = labs[0];
    const model = getModel(lab.model.id, lab.model.version);
    const options = { seed: lab.seed, durationMs: lab.durationMs, controls: lab.initialControls };
    const inspected = new SimulationRun(model, options);
    inspected.advanceTo(10_000);
    inspected.setControls({ workers: 9 });
    inspected.advanceTo(15_000);
    const before = { record: structuredClone(inspected.record()), metrics: inspected.metrics() };
    const history = new RunHistory(inputsOf(inspected.record()));
    history.at(500);
    history.at(inspected.record().processedEvents);
    history.at(10);
    expect(inspected.record()).toEqual(before.record);
    expect(inspected.metrics()).toEqual(before.metrics);
    inspected.runToEnd();

    const untouched = new SimulationRun(model, options);
    untouched.advanceTo(10_000);
    untouched.setControls({ workers: 9 });
    untouched.runToEnd();
    expect(inspected.record()).toEqual(untouched.record());
  });

  it("the log window ends at the cursor", () => {
    const live = phantomRun(5);
    expect(live.record().processedEvents).toBeGreaterThan(80);
    const view = new RunHistory(inputsOf(live.record())).at(80, 20);
    expect(view.log).toHaveLength(20);
    expect(view.log.at(-1)!.ordinal).toBe(80);
    expect(view.log[0].ordinal).toBe(61);
  });
});

describe("metric evidence (P4-05-02)", () => {
  // Whole runs of every lab, with per-event readings: it grows with each lab, so it gets a longer timeout.
  it("every metric that moved in each lab traces to the events that moved it", { timeout: 30_000 }, () => {
    labs.forEach((lab, index) => {
      const run = liveRun(index);
      run.runToEnd();
      const model = getModel(lab.model.id, lab.model.version);
      const ids = model.metrics.map((metric) => metric.id);
      const start = liveRun(index).metrics();
      const final = run.metrics();
      const evidence = metricEvidence(inputsOf(run.record()), ids, run.record().processedEvents, { window: Infinity });
      for (const id of ids) {
        const moved = (start[id] ?? null) !== (final[id] ?? null);
        if (!moved) continue;
        const { changes, latest } = evidence[id];
        expect(changes, `${lab.id}.${id}`).toBeGreaterThan(0);
        expect(latest.at(-1)!.after, `${lab.id}.${id}`).toBe(final[id] ?? null);
        expect(latest.at(-1)!.event.ordinal).toBeLessThanOrEqual(run.record().processedEvents);
      }
    });
  });

  it("attributes a change made by an injected fault's events, not the injection", () => {
    const live = phantomRun(2);
    const evidence = metricEvidence(inputsOf(live.record()), ["lostResponses"], live.record().processedEvents, { window: Infinity });
    expect(evidence.lostResponses.changes).toBeGreaterThan(0);
    expect(evidence.lostResponses.latest.every((change) => change.event.atMs >= 4_000)).toBe(true);
  });

  it("measures only the window before the ordinal, and says where it starts", () => {
    const live = phantomRun(4);
    const end = live.record().processedEvents;
    const whole = metricEvidence(inputsOf(live.record()), ["succeeded"], end, { window: Infinity, keep: 1000 });
    const recent = metricEvidence(inputsOf(live.record()), ["succeeded"], end, { window: 40, keep: 1000 });
    expect(recent.succeeded.fromOrdinal).toBe(end - 39);
    expect(recent.succeeded.latest).toEqual(whole.succeeded.latest.filter((change) => change.event.ordinal >= end - 39));
  });
});

describe("observations (P4-05-10)", () => {
  const log = new RunHistory(inputsOf(phantomRun(1).record())).logTo(100);

  it("cite events from the log up to the moment observed", () => {
    expect(checkObservation({ text: "A response was lost here.", ordinal: 100, atMs: 0, evidence: [log[90].id] }, log)).toEqual([]);
  });

  it("are refused without text, without evidence, or citing unknown or later events", () => {
    expect(checkObservation({ text: " ", ordinal: 100, atMs: 0, evidence: [] }, log)).toEqual([
      "Write what you observed.",
      "Cite at least one event from the log.",
    ]);
    expect(checkObservation({ text: "x", ordinal: 50, atMs: 0, evidence: ["e999999", log[90].id] }, log)).toEqual([
      "Event e999999 isn't in the log.",
      `Event ${log[90].id} happens after the moment you're observing.`,
    ]);
  });
});
