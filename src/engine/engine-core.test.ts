import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { getLab } from "../content/labs";
import { overloadedOutpostModel } from "./models/overloaded-outpost";
import { randomStream } from "./random";
import { SimulationRun, type TraceEntry } from "./run";
import {
  BudgetExceeded,
  DEFAULT_BUDGETS,
  PRIORITY,
  Scheduler,
  type ScheduledEvent,
} from "./scheduler";

/**
 * #102: the 7.4 engine core. Property tests use seeded loops (no extra
 * dependency) and put the failing seed in the assertion message.
 */

const lab = getLab("overloaded-outpost")!;

function draft(at: number, priority: number, type = "x") {
  return { at, priority, type, payload: null };
}

describe("no wall clock in model decisions (#107)", () => {
  // Everything that decides what happens in a run. The worker host and
  // controller may use timers, only to yield and for the watchdog; neither
  // feeds the run.
  const decisionCode = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "worker" ? [] : decisionCode(path);
      return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
    });

  it("reads no clock, timer or unseeded randomness anywhere a run is decided", () => {
    const files = decisionCode(resolve(__dirname));
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/\bDate\b|performance\.now|Math\.random|setTimeout|setInterval|requestAnimationFrame/);
    }
  });
});

describe("the kit's starter smoke checks (#102)", () => {
  it("a response at the exact deadline wins over the timeout", () => {
    const queue = new Scheduler();
    queue.schedule(draft(10, PRIORITY.timeout, "timeout"));
    queue.schedule(draft(10, PRIORITY.response, "response"));
    expect(queue.next()?.type).toBe("response");
    expect(queue.next()?.type).toBe("timeout");
  });

  it("consuming one stream never shifts another", () => {
    const a = randomStream(42, "workload");
    const b = randomStream(42, "workload");
    const c = randomStream(42, "faults");
    expect(a()).toBe(b());
    c();
    expect(a()).toBe(b());
  });
});

describe("scheduler", () => {
  it("orders fault transitions, responses, timeouts and dispatch at one instant", () => {
    const queue = new Scheduler();
    queue.schedule(draft(5, PRIORITY.dispatch, "dispatch"));
    queue.schedule(draft(5, PRIORITY.timeout, "timeout"));
    queue.schedule(draft(5, PRIORITY.fault, "fault"));
    queue.schedule(draft(5, PRIORITY.response, "response"));
    expect([1, 2, 3, 4].map(() => queue.next()!.type)).toEqual([
      "fault",
      "response",
      "timeout",
      "dispatch",
    ]);
  });

  it("rejects retroactive events: the past, and an earlier priority at the current instant", () => {
    const queue = new Scheduler();
    queue.schedule(draft(10, PRIORITY.timeout));
    queue.next();
    expect(() => queue.schedule(draft(9, PRIORITY.fault))).toThrow(
      /invalid event order/,
    );
    expect(() => queue.schedule(draft(10, PRIORITY.response))).toThrow(
      /invalid event order/,
    );
    expect(() => queue.schedule(draft(10, PRIORITY.timeout))).not.toThrow();
    expect(() => queue.schedule(draft(10.5, PRIORITY.timeout))).toThrow(
      /invalid event order/,
    );
  });

  it("gives deterministic ids in scheduling order", () => {
    const ids = () => {
      const queue = new Scheduler();
      return [3, 1, 2].map((at) => queue.schedule(draft(at, 0)).id);
    };
    expect(ids()).toEqual(["e0", "e1", "e2"]);
    expect(ids()).toEqual(ids());
  });

  it("cancels a stale timeout by its token", () => {
    const queue = new Scheduler();
    const timeout = queue.schedule(draft(100, PRIORITY.timeout, "timeout"));
    queue.schedule(draft(40, PRIORITY.response, "response"));
    expect(queue.pending).toBe(2);
    expect(queue.next()!.type).toBe("response");
    expect(queue.cancel(timeout.id)).toBe(true);
    expect(queue.pending).toBe(0);
    expect(queue.cancel(timeout.id)).toBe(false);
    expect(queue.cancel("e999")).toBe(false);
    expect(queue.next()).toBeUndefined();
    expect(queue.processed).toBe(1);
  });

  it("property: pops in (time, priority, sequence) order with monotonic time, cancellations included", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const random = randomStream(seed, "property");
      const queue = new Scheduler({
        ...DEFAULT_BUDGETS,
        horizonMs: Number.MAX_SAFE_INTEGER,
      });
      const live = new Map<string, ScheduledEvent>();
      const popped: ScheduledEvent[] = [];
      for (let operation = 0; operation < 300; operation++) {
        const roll = random();
        if (roll < 0.55) {
          const at = queue.now + Math.floor(random() * 20);
          const lowest =
            at === queue.now && popped.length > 0 ? popped.at(-1)!.priority : 0;
          const event = queue.schedule(
            draft(at, lowest + Math.floor(random() * 4) * 10),
          );
          live.set(event.id, event);
        } else if (roll < 0.65 && live.size > 0) {
          const ids = [...live.keys()];
          const id = ids[Math.floor(random() * ids.length)];
          expect(queue.cancel(id), `seed ${seed}`).toBe(true);
          live.delete(id);
        } else {
          const event = queue.next();
          if (!event) continue;
          live.delete(event.id);
          const expected = [...live.values(), event].sort(
            (a, b) =>
              a.at - b.at || a.priority - b.priority || a.sequence - b.sequence,
          )[0];
          expect(event.id, `seed ${seed}: popped out of order`).toBe(
            expected.id,
          );
          if (popped.length > 0)
            expect(
              event.at,
              `seed ${seed}: time went back`,
            ).toBeGreaterThanOrEqual(popped.at(-1)!.at);
          popped.push(event);
        }
        expect(queue.pending, `seed ${seed}: pending count`).toBe(live.size);
      }
    }
  });
});

describe("random streams", () => {
  it("property: draws from other streams never shift a stream", () => {
    for (let seed = 0; seed < 100; seed++) {
      const alone = randomStream(seed, "workload");
      const expected = Array.from({ length: 50 }, () => alone());

      const chooser = randomStream(seed, "chooser");
      const streams = ["faults", "jitter", "service"].map((name) =>
        randomStream(seed, name),
      );
      const interleaved = randomStream(seed, "workload");
      const actual: number[] = [];
      while (actual.length < 50) {
        if (chooser() < 0.5) actual.push(interleaved());
        else streams[Math.floor(chooser() * streams.length)]();
      }
      expect(actual, `seed ${seed}`).toEqual(expected);
    }
  });
});

function outpostRun(
  budgets = DEFAULT_BUDGETS,
  durationMs = lab.durationMs,
  captureTrace = false,
) {
  return new SimulationRun(overloadedOutpostModel, {
    seed: lab.seed,
    durationMs,
    controls: lab.initialControls,
    budgets,
    captureTrace,
  });
}

describe("run lifecycle", () => {
  it("goes ready → running → completed, and step processes exactly one event", () => {
    const run = outpostRun();
    expect(run.status).toBe("ready");
    expect(run.step()).toBe(true);
    expect(run.status).toBe("running");
    expect(run.scheduler.processed).toBe(1);
    run.step();
    expect(run.scheduler.processed).toBe(2);
    run.runToEnd();
    expect(run.status).toBe("completed");
    expect(run.step()).toBe(false);
  });

  it("cancel stops the run where it is, and it can't be resumed", () => {
    const run = outpostRun();
    run.advanceTo(5_000, 100_000);
    const processed = run.scheduler.processed;
    run.cancel();
    expect(run.status).toBe("cancelled");
    expect(run.step()).toBe(false);
    expect(run.scheduler.processed).toBe(processed);
    expect(() => run.setControls({ workers: 9 })).toThrow(/finished/);
    expect(run.record().status).toBe("cancelled");
  });
});

describe("budgets: each stops the run explicitly", () => {
  it.each([
    ["maxProcessedEvents", { maxProcessedEvents: 300 }, lab.durationMs],
    ["maxPendingEvents", { maxPendingEvents: 3 }, lab.durationMs],
    ["horizonMs", { horizonMs: 5_000 }, lab.durationMs],
    ["maxRetainedBytes", { maxRetainedBytes: 2_000 }, lab.durationMs],
  ] as const)("%s", (budget, limit, durationMs) => {
    const run = outpostRun({ ...DEFAULT_BUDGETS, ...limit }, durationMs);
    run.runToEnd();
    expect(run.status).toBe("budget-exhausted");
    expect(run.error).toBe(new BudgetExceeded(budget).message);
    // Nothing more happens after the stop.
    const processed = run.scheduler.processed;
    expect(run.step()).toBe(false);
    expect(run.scheduler.processed).toBe(processed);
  });

  it("counts retained bytes as samples and commands accumulate", () => {
    const run = outpostRun();
    run.advanceTo(3_000, 100_000);
    const before = run.retainedBytes;
    expect(before).toBeGreaterThan(0);
    run.setControls({ workers: 8 });
    expect(run.retainedBytes).toBeGreaterThan(before);
  });

  it("the retained-bytes budget also stops a run on a control change", () => {
    const probe = outpostRun();
    probe.advanceTo(2_000, 100_000);
    // Room for what two seconds keep, but not for one more command.
    const run = outpostRun({
      ...DEFAULT_BUDGETS,
      maxRetainedBytes: probe.retainedBytes + 5,
    });
    run.advanceTo(2_000, 100_000);
    expect(run.status).toBe("running");
    run.setControls({ workers: 8 });
    expect(run.status).toBe("budget-exhausted");
    expect(run.error).toMatch(/maxRetainedBytes/);
  });
});

// The golden trace pins the engine's exact event order on one lab, with a
// mid-run change. Regenerate only for an intended engine change, with the
// owner's approval, like the registry baseline:
//   UPDATE_GOLDEN_TRACE=1 npx vitest run src/engine/engine-core.test.ts
const GOLDEN = resolve("src/engine/__fixtures__/golden-trace.json");

type Golden = {
  lab: string;
  seed: number;
  change: { atMs: number; controls: Record<string, number | string> };
  traceHash: string;
  processedEvents: number;
  firstEvents: TraceEntry[];
  eventsAroundChange: TraceEntry[];
  finalMetrics: Record<string, number | null>;
};

function goldenRun(): Golden {
  const run = outpostRun(DEFAULT_BUDGETS, lab.durationMs, true);
  run.advanceTo(10_000, 1_000_000);
  run.setControls({ workers: 10 });
  const ordinal = run.scheduler.processed;
  run.runToEnd();
  return {
    lab: lab.id,
    seed: lab.seed,
    change: { atMs: 10_000, controls: { workers: 10 } },
    traceHash: run.record().traceHash,
    processedEvents: run.scheduler.processed,
    firstEvents: run.trace.slice(0, 40),
    eventsAroundChange: run.trace.slice(ordinal - 10, ordinal + 10),
    finalMetrics: run.metrics(),
  };
}

describe("golden engine trace", () => {
  it("matches the committed trace", () => {
    const actual = goldenRun();
    if (process.env.UPDATE_GOLDEN_TRACE) {
      writeFileSync(GOLDEN, `${JSON.stringify(actual, null, 2)}\n`);
    }
    const expected = JSON.parse(readFileSync(GOLDEN, "utf8")) as Golden;
    expect(actual).toEqual(expected);
  });

  it("is identical across repeated runs, event by event", () => {
    const a = outpostRun(DEFAULT_BUDGETS, lab.durationMs, true);
    const b = outpostRun(DEFAULT_BUDGETS, lab.durationMs, true);
    a.runToEnd();
    b.runToEnd();
    expect(a.trace).toEqual(b.trace);
    expect(a.trace.length).toBe(a.scheduler.processed);
  });
});
