import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { randomStream } from "../random";
import { SimulationRun } from "../run";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { fakeContext } from "./model-testing";
import {
  posseStaysTogetherModel as model,
  type PosseState,
} from "./posse-stays-together";

function setup(values: ControlValues = {}) {
  const harness = fakeContext<string, never>(0);
  const state = model.init(
    harness.context as never,
    validateControls(model.controls, values),
  );
  harness.scheduled.length = 0;
  const handle = (type: string, at: number, payload: object = {}) => {
    harness.context.now = at;
    model.handle(
      state,
      {
        type,
        at,
        priority: 0,
        payload,
        sequence: 0,
        id: "e",
      } as ScheduledEvent<never, never>,
      harness.context as never,
    );
  };
  const of = (type: string) =>
    harness.scheduled.filter((draft) => draft.type === type);
  return {
    ...harness,
    state,
    handle,
    of,
    metrics: () => model.measure(state, harness.context.now),
  };
}

describe("posse-stays-together transitions", () => {
  it("start: every rider takes its first step; rider 1's failure is scheduled", () => {
    const t = setup({ failAtMs: 2_000 });
    t.handle("start", 0);
    expect(
      t.of("step").map((d) => [d.at, (d.payload as { rider: number }).rider]),
    ).toEqual([
      [500, 0],
      [500, 1],
      [500, 2],
      [500, 3],
    ]);
    expect(t.of("fail")).toEqual([
      expect.objectContaining({
        at: 2_000,
        priority: PRIORITY.fault,
        payload: { rider: 0 },
      }),
    ]);
  });

  it("step: progress, then the next step at the next await", () => {
    const t = setup();
    t.handle("start", 0);
    t.handle("step", 500, { rider: 1 });
    expect(t.state.riders[1].workDoneMs).toBe(500);
    expect(t.of("step").at(-1)).toMatchObject({
      at: 1_000,
      payload: { rider: 1 },
    });
  });

  it("step: a rider with all its work done completes", () => {
    const t = setup({ taskMs: 1_000 });
    t.handle("start", 0);
    t.handle("step", 500, { rider: 2 });
    t.handle("step", 1_000, { rider: 2 });
    expect(t.state.riders[2].status).toBe("completed");
  });

  it("independent: the first failure leaves the scope with the others still running", () => {
    const t = setup({ scope: "independent" });
    t.handle("start", 0);
    t.handle("fail", 1_500, { rider: 0 });
    expect(t.state.scope).toMatchObject({
      status: "exited",
      exitedAtMs: 1_500,
      raised: "exception",
    });
    expect(t.metrics().activeAtExit).toBe(3);
    expect(t.state.riders.slice(1).every((r) => !r.cancelRequested)).toBe(true);
  });

  it("independent: work after the exit is orphan work, counted from the exit", () => {
    const t = setup({ scope: "independent" });
    t.handle("start", 0);
    t.handle("step", 500, { rider: 1 });
    t.handle("fail", 700, { rider: 0 });
    t.handle("step", 1_000, { rider: 1 }); // the step began at 500; 300 ms of it was orphaned
    expect(t.metrics().orphanWorkMs).toBe(300);
  });

  it("structured: a failure requests cancellation of every unfinished rider and waits", () => {
    const t = setup({ scope: "structured" });
    t.handle("start", 0);
    t.handle("fail", 1_500, { rider: 0 });
    expect(t.state.scope.status).toBe("running");
    expect(t.state.riders.map((r) => r.cancelRequested)).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(t.cancelled).toHaveLength(1); // rider 1's pending step
  });

  it("structured: the cancellation lands at the next await, never mid-step", () => {
    const t = setup({ scope: "structured", cleanupMs: 300 });
    t.handle("start", 0);
    t.handle("fail", 200, { rider: 0 });
    expect(t.state.riders[1].status).toBe("running");
    t.handle("step", 500, { rider: 1 });
    expect(t.state.riders[1].status).toBe("cleaning-up");
    expect(t.of("cleanupDone")).toEqual([
      expect.objectContaining({ at: 800, payload: { rider: 1 } }),
    ]);
  });

  it("structured: the scope exits only when the last cleanup finishes, raising an ExceptionGroup", () => {
    const t = setup({ scope: "structured" });
    t.handle("start", 0);
    t.handle("fail", 200, { rider: 0 });
    for (const rider of [1, 2, 3]) t.handle("step", 500, { rider });
    t.handle("cleanupDone", 800, { rider: 1 });
    t.handle("cleanupDone", 800, { rider: 2 });
    expect(t.state.scope.status).toBe("running");
    t.handle("cleanupDone", 800, { rider: 3 });
    expect(t.state.scope).toMatchObject({
      status: "exited",
      raised: "exception-group",
    });
    expect(t.metrics()).toMatchObject({
      activeAtExit: 0,
      cancelled: 3,
      failed: 1,
      cleanupsStarted: 3,
      cleanupsFinished: 3,
    });
  });

  it("a rider that catches CancelledError carries on, and the group waits for it", () => {
    const t = setup({
      scope: "structured",
      swallowCancel: "yes",
      taskMs: 1_000,
    });
    t.handle("start", 0);
    t.handle("fail", 200, { rider: 0 });
    t.handle("step", 500, { rider: 3 });
    expect(t.state.riders[3]).toMatchObject({
      status: "running",
      cancelRequested: false,
    });
    expect(t.metrics().ignoredCancels).toBe(1);
    t.handle("step", 1_000, { rider: 3 });
    expect(t.state.riders[3].status).toBe("completed");
  });

  it("a stall lengthens the stretch between awaits", () => {
    const t = setup();
    t.fault("stall", "rider-2", { extraMs: 1_000 });
    t.handle("start", 0);
    expect(
      t.of("step").find((d) => (d.payload as { rider: number }).rider === 1)
        ?.at,
    ).toBe(1_500);
  });

  it("a raise fault fails the rider at once; a second failure joins the group", () => {
    const t = setup({ scope: "structured" });
    t.handle("start", 0);
    model.onFault!(
      t.state,
      {
        id: "r",
        type: "raise",
        target: "rider-3",
        params: {},
        sinceMs: 0,
        untilMs: null,
      },
      "active",
      t.context as never,
    );
    expect(t.state.riders[2].status).toBe("failed");
    t.handle("fail", 1_500, { rider: 0 }); // rider 1 was already asked to cancel: still running, so it fails
    expect(t.state.scope.failures).toBe(2);
  });

  it("a failure after the riders finished changes nothing", () => {
    const t = setup({ taskMs: 1_000 });
    t.handle("start", 0);
    t.state.riders[0].status = "completed";
    t.handle("fail", 1_500, { rider: 0 });
    expect(t.state.scope.failures).toBe(0);
  });
});

describe("posse-stays-together experiment", () => {
  function run(controls: ControlValues, seed = 3, faults: FaultPolicy[] = []) {
    const r = new SimulationRun(model, {
      seed,
      durationMs: 20_000,
      controls,
      faults,
    });
    r.runToEnd();
    return r;
  }

  it("independent tasks (counterexample): the scope exits with three riders still running", () => {
    const m = run({ scope: "independent" }).metrics();
    expect(m).toMatchObject({
      scopeExitedAtMs: 1_500,
      activeAtExit: 3,
      completed: 3,
      cancelled: 0,
    });
    expect(m.orphanWorkMs).toBeGreaterThan(10_000);
  });

  it("a structured scope (passing): no rider is active after it exits; every cleanup finishes", () => {
    const m = run({ scope: "structured" }).metrics();
    expect(m).toMatchObject({
      activeAtExit: 0,
      orphanWorkMs: 0,
      cancelled: 3,
      cleanupsStarted: 3,
      cleanupsFinished: 3,
    });
  });

  it("a cleanup of zero length finishes at the same instant", () => {
    const r = run({
      scope: "structured",
      stepMs: 1_500,
      taskMs: 4_000,
      failAtMs: 2_500,
      cleanupMs: 0,
    });
    expect(r.status).toBe("completed");
    expect(r.metrics()).toMatchObject({
      scopeExitedAtMs: 3_000,
      cleanupsFinished: 3,
    });
  });

  it("a swallowed cancellation keeps the scope waiting until that rider finishes its work", () => {
    const m = run({ scope: "structured", swallowCancel: "yes" }).metrics();
    expect(m).toMatchObject({
      scopeExitedAtMs: 6_000,
      activeAtExit: 0,
      ignoredCancels: 1,
      completed: 1,
    });
  });

  it("property: a structured scope never exits with an active rider, and every cleanup finishes", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = randomStream(seed, "posse");
      const controls = {
        scope: "structured",
        taskMs: 1_000 + 500 * Math.floor(random() * 19),
        stepMs: 100 * (1 + Math.floor(random() * 20)),
        failAtMs: 500 + 500 * Math.floor(random() * 19),
        cleanupMs: 100 * Math.floor(random() * 21),
        swallowCancel: random() < 0.3 ? "yes" : "no",
      };
      const faults: FaultPolicy[] = [
        {
          id: "stall",
          type: "stall",
          target: `rider-${1 + Math.floor(random() * 4)}`,
          atMs: Math.floor(random() * 5_000),
          durationMs: 3_000,
          params: { extraMs: 100 * (1 + Math.floor(random() * 30)) },
        },
      ];
      const r = run(controls, seed, faults);
      const m = r.metrics();
      const label = `seed ${seed}: ${JSON.stringify(controls)}`;
      expect(r.status, label).toBe("completed");
      expect(m.scopeExited, label).toBe(1);
      expect(m.activeAtExit, label).toBe(0);
      expect(m.orphanWorkMs, label).toBe(0);
      expect(m.cleanupsFinished, label).toBe(m.cleanupsStarted);
      const state = r.modelStateForTests as PosseState;
      expect(
        state.riders.every((rider) => rider.status !== "running"),
        label,
      ).toBe(true);
    }
  });

  it("is deterministic", () => {
    expect(run({ scope: "structured" }).record()).toEqual(
      run({ scope: "structured" }).record(),
    );
  });
});
