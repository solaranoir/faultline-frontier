import { describe, expect, it } from "vitest";

import {
  combine,
  FaultRejected,
  validateFault,
  type ActiveFault,
  type FaultPolicy,
  type FaultTypeSpec,
} from "./faults";
import { serviceCallModel, type ServiceCallState } from "./models/service-call";
import { serviceCall } from "./models/shared/service";
import { getModel } from "./registry";
import { SimulationRun } from "./run";

const types = serviceCallModel.faultTypes!;
const targets = serviceCallModel.targets!;

function fault(overrides: Partial<FaultPolicy> = {}): FaultPolicy {
  return {
    id: "f1",
    type: "latency",
    target: "alpha",
    atMs: 1_000,
    durationMs: 2_000,
    params: {},
    ...overrides,
  };
}

const scheduled = { when: "scheduled" as const, nowMs: 0, horizonMs: 10_000 };

function run(
  faults: FaultPolicy[] = [],
  extra: Partial<ConstructorParameters<typeof SimulationRun>[1]> = {},
) {
  return new SimulationRun(serviceCallModel, {
    seed: 7,
    durationMs: 10_000,
    faults,
    ...extra,
  });
}

describe("fault registry (P4-03-01)", () => {
  it("accepts a declared fault and fills its parameter defaults", () => {
    expect(
      validateFault(types, targets, fault(), [], scheduled).params,
    ).toEqual({ extraMs: 500 });
  });

  it.each([
    ["an unknown type", fault({ type: "meteor" }), /unknown fault type/],
    [
      "a target the type can't take",
      fault({ target: "database" }),
      /can't target/,
    ],
    ["a bad id", fault({ id: "Not OK!" }), /invalid fault id/],
    ["a start outside the run", fault({ atMs: 20_000 }), /outside the run/],
    ["a start in the past", fault({ atMs: -1 }), /outside the run/],
    ["a zero duration", fault({ durationMs: 0 }), /positive duration/],
    [
      "an out-of-range parameter",
      fault({ params: { extraMs: 1 } }),
      /invalid value for extraMs/,
    ],
    [
      "an unknown parameter",
      fault({ params: { volts: 3 } }),
      /unknown control: volts/,
    ],
  ])("rejects %s", (_name, policy, message) => {
    expect(() => validateFault(types, targets, policy, [], scheduled)).toThrow(
      message,
    );
  });

  it("rejects a duplicate id, and a type the lab doesn't offer", () => {
    expect(() =>
      validateFault(types, targets, fault(), [fault()], scheduled),
    ).toThrow(/duplicate fault id/);
    expect(() =>
      validateFault(types, targets, fault(), [], {
        ...scheduled,
        allowedTypes: ["outage"],
      }),
    ).toThrow(/doesn't offer latency/);
  });

  it("honours each type's mutability", () => {
    const fixed: FaultTypeSpec[] = types.map((type) => ({
      ...type,
      mutability: { scheduled: true, runtime: false },
    }));
    expect(() =>
      validateFault(fixed, targets, fault(), [], {
        ...scheduled,
        when: "runtime",
      }),
    ).toThrow(/can't be injected during a run/);
    const live: FaultTypeSpec[] = types.map((type) => ({
      ...type,
      mutability: { scheduled: false, runtime: true },
    }));
    expect(() => validateFault(live, targets, fault(), [], scheduled)).toThrow(
      /can't be scheduled/,
    );
  });

  it("rejects an overlapping fault when its type says so, and allows one after it", () => {
    const exclusive: FaultTypeSpec[] = types.map((type) => ({
      ...type,
      overlap: { kind: "reject" },
    }));
    const first = fault();
    expect(() =>
      validateFault(
        exclusive,
        targets,
        fault({ id: "f2", atMs: 2_500 }),
        [first],
        scheduled,
      ),
    ).toThrow(FaultRejected);
    expect(() =>
      validateFault(
        exclusive,
        targets,
        fault({ id: "f2", target: "bravo" }),
        [first],
        scheduled,
      ),
    ).not.toThrow();
    expect(() =>
      validateFault(
        exclusive,
        targets,
        fault({ id: "f2", atMs: 3_000 }),
        [first],
        scheduled,
      ),
    ).not.toThrow();
    expect(() =>
      validateFault(
        exclusive,
        targets,
        fault({ id: "f3", atMs: 5_000 }),
        [fault({ durationMs: null })],
        scheduled,
      ),
    ).toThrow(/overlaps/);
  });

  it("a run rejects a fault its model doesn't declare, and models without faults take none", () => {
    expect(() => run([fault({ type: "meteor" })])).toThrow(FaultRejected);
    const outpost = getModel("overloaded-outpost", 1);
    expect(
      () =>
        new SimulationRun(outpost, {
          seed: 1,
          durationMs: 1_000,
          faults: [fault()],
        }),
    ).toThrow(/unknown fault type/);
  });
});

describe("fault lifecycle (P4-03-02)", () => {
  it("goes configured → scheduled → active → resolved, on the fault events", () => {
    const r = run([fault()], { captureTrace: true });
    expect(r.faultPhases()).toEqual({ f1: "scheduled" });
    r.advanceTo(999, 1_000_000);
    expect(r.faultPhases()).toEqual({ f1: "scheduled" });
    r.advanceTo(1_000, 1_000_000);
    expect(r.faultPhases()).toEqual({ f1: "active" });
    expect(r.currentFaults()).toMatchObject([
      { id: "f1", sinceMs: 1_000, untilMs: 3_000 },
    ]);
    r.advanceTo(3_000, 1_000_000);
    expect(r.faultPhases()).toEqual({ f1: "resolved" });
    expect(r.currentFaults()).toEqual([]);

    const faultEvents = r.trace.filter((entry) =>
      entry.type.startsWith("engine:fault"),
    );
    expect(
      faultEvents.map((entry) => [entry.type, entry.atMs, entry.priority]),
    ).toEqual([
      ["engine:fault-activate", 1_000, 0],
      ["engine:fault-resolve", 3_000, 0],
    ]);
  });

  it("activates before anything else at its instant", () => {
    const r = run([fault({ atMs: 2_000 })], { captureTrace: true });
    r.runToEnd();
    const atTwo = r.trace.filter((entry) => entry.atMs === 2_000);
    expect(atTwo[0].type).toBe("engine:fault-activate");
  });

  it("a fault with no duration lasts to the end", () => {
    const r = run([fault({ durationMs: null })]);
    r.runToEnd();
    expect(r.faultPhases()).toEqual({ f1: "active" });
  });

  it("a runtime fault starting now applies at this boundary, is recorded, and replays identically", () => {
    function live() {
      const r = run();
      r.advanceTo(4_000, 1_000_000);
      r.injectFault(
        fault({ id: "live", type: "outage", atMs: r.now, durationMs: 1_000 }),
      );
      expect(r.faultPhases()).toEqual({ live: "active" });
      r.runToEnd();
      return r;
    }
    const a = live();
    const b = live();
    expect(a.commands).toHaveLength(1);
    expect(a.commands[0]).toMatchObject({
      atMs: a.commands[0].atMs,
      fault: { id: "live", type: "outage" },
    });
    expect(a.record().traceHash).toBe(b.record().traceHash);
    expect(a.record().traceHash).not.toBe(run().record().traceHash);
    expect(a.metrics().alphaRejected).toBeGreaterThan(0);

    // Replaying the command at its recorded ordinal gives the same run.
    const replay = run();
    const command = a.commands[0];
    while (replay.scheduler.processed < command.ordinal) replay.step();
    if ("fault" in command) replay.injectFault(command.fault);
    replay.runToEnd();
    expect(replay.record()).toEqual(a.record());
  });

  it("a runtime fault can be scheduled for later in the run", () => {
    const r = run();
    r.advanceTo(2_000, 1_000_000);
    r.injectFault(fault({ id: "later", atMs: 5_000 }));
    expect(r.faultPhases()).toEqual({ later: "scheduled" });
    r.advanceTo(5_000, 1_000_000);
    expect(r.faultPhases()).toEqual({ later: "active" });
  });

  it("can't inject into a finished run, or one starting in the past", () => {
    const r = run();
    r.advanceTo(3_000, 1_000_000);
    expect(() => r.injectFault(fault({ atMs: 1_000 }))).toThrow(
      /outside the run/,
    );
    r.runToEnd();
    expect(() => r.injectFault(fault({ atMs: 9_000 }))).toThrow(/finished/);
  });

  it("a run without faults is exactly the run it was before faults existed", () => {
    const a = run();
    const b = run([]);
    a.runToEnd();
    b.runToEnd();
    expect(a.record()).toEqual(b.record());
    expect(a.record().faults).toEqual([]);
  });
});

describe("target isolation (P4-03-03)", () => {
  it("a model sees only the faults on the target it asks about", () => {
    const seen: Record<string, string[]> = {};
    const spy = {
      ...serviceCallModel,
      handle(
        state: ServiceCallState,
        event: Parameters<typeof serviceCallModel.handle>[1],
        context: Parameters<typeof serviceCallModel.handle>[2],
      ) {
        for (const target of ["alpha", "bravo"]) {
          for (const active of context.faults(target))
            (seen[target] ??= []).push(active.id);
        }
        serviceCallModel.handle(state, event, context);
      },
    };
    const r = new SimulationRun(spy, {
      seed: 1,
      durationMs: 5_000,
      faults: [
        fault({ id: "a", target: "alpha" }),
        fault({ id: "b", type: "outage", target: "bravo", atMs: 2_000 }),
      ],
    });
    r.runToEnd();
    expect(new Set(seen.alpha)).toEqual(new Set(["a"]));
    expect(new Set(seen.bravo)).toEqual(new Set(["b"]));
  });

  it("tells the model when a fault on one of its targets starts and ends", () => {
    const calls: [string, string, number][] = [];
    const spy = {
      ...serviceCallModel,
      onFault: (
        _state: ServiceCallState,
        active: ActiveFault,
        phase: "active" | "resolved",
      ) => calls.push([active.id, phase, active.sinceMs]),
    };
    const r = new SimulationRun(spy, {
      seed: 1,
      durationMs: 5_000,
      faults: [fault()],
    });
    r.runToEnd();
    expect(calls).toEqual([
      ["f1", "active", 1_000],
      ["f1", "resolved", 1_000],
    ]);
  });
});

describe("overlap rules (P4-03-04)", () => {
  const active = (
    type: string,
    params: Record<string, number>,
  ): ActiveFault => ({
    id: `${type}-${JSON.stringify(params)}`,
    type,
    target: "alpha",
    params,
    sinceMs: 0,
    untilMs: null,
  });
  const fixed = (values: Record<string, number>) => (aspect: string) =>
    values[aspect] ?? 0.5;

  it("latency faults add up", () => {
    const faults = [
      active("latency", { extraMs: 200 }),
      active("latency", { extraMs: 300 }),
    ];
    expect(
      serviceCall(faults, { baseLatencyMs: 100 }, fixed({ latency: 0.5 }))
        .latencyMs,
    ).toBe(600);
  });

  it("error and loss faults are independent chances", () => {
    expect(
      combine.independentPercent(
        [active("errors", { percent: 50 }), active("errors", { percent: 50 })],
        "percent",
      ),
    ).toBe(0.75);
    const faults = [
      active("errors", { percent: 50 }),
      active("errors", { percent: 50 }),
    ];
    expect(
      serviceCall(faults, { baseLatencyMs: 100 }, fixed({ error: 0.74 }))
        .result,
    ).toBe("failed");
    expect(
      serviceCall(faults, { baseLatencyMs: 100 }, fixed({ error: 0.76 }))
        .result,
    ).toBe("ok");
  });

  it("an outage rejects whatever else is active, and two outages are the same as one", () => {
    const one = serviceCall(
      [active("outage", {})],
      { baseLatencyMs: 100 },
      fixed({}),
    );
    const two = serviceCall(
      [
        active("outage", {}),
        active("outage", {}),
        active("latency", { extraMs: 900 }),
      ],
      { baseLatencyMs: 100 },
      fixed({}),
    );
    expect(one).toEqual({
      latencyMs: 1,
      result: "rejected",
      responseLost: false,
    });
    expect(two).toEqual(one);
  });

  it("every combine-type fault documents its rule", () => {
    for (const type of [...types, ...getModel("phantom-post", 1).faultTypes!]) {
      if (type.overlap.kind === "combine")
        expect(type.overlap.rule.length, type.id).toBeGreaterThan(10);
    }
  });
});
