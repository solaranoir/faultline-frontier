import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { SimulationRun } from "../run";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { fakeContext } from "./model-testing";
import {
  OPERATION_EVERY_MS,
  phantomPostModel as model,
  type PhantomState,
} from "./phantom-post";

type Harness = ReturnType<typeof fakeContext<string, never>>;

function setup(values: ControlValues = {}) {
  const harness = fakeContext<string, never>(0) as Harness;
  const state = model.init(
    harness.context as never,
    validateControls(model.controls, values),
  );
  harness.scheduled.length = 0;
  const handle = (type: string, at: number, payload: object) => {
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
  const last = (type: string) =>
    harness.scheduled.filter((draft) => draft.type === type).at(-1)!;
  return {
    ...harness,
    state,
    handle,
    last,
    metrics: () => model.measure(state, harness.context.now),
  };
}

describe("phantom-post model: transitions", () => {
  it("starts empty, with the first operation at 0 ms", () => {
    const harness = fakeContext(0);
    const state = model.init(
      harness.context as never,
      validateControls(model.controls, {}),
    );
    expect(state.rows.size).toBe(0);
    expect(harness.scheduled).toMatchObject([
      { type: "operation", at: 0, priority: PRIORITY.dispatch },
    ]);
    expect(model.measure(state, 0)).toMatchObject({
      operations: 0,
      committedRows: 0,
      duplicateRows: 0,
    });
  });

  it("operation: a new key, the first attempt with its timeout, and the next operation", () => {
    const t = setup();
    t.handle("operation", 0, { op: 0 });
    expect(
      t.scheduled.map((draft) => [draft.type, draft.at, draft.priority]),
    ).toEqual([
      ["arrive", 30, PRIORITY.dispatch],
      ["timeout", 800, PRIORITY.timeout],
      ["operation", OPERATION_EVERY_MS, PRIORITY.dispatch],
    ]);
    expect(t.metrics()).toMatchObject({
      operations: 1,
      inFlight: 1,
      retries: 0,
    });
  });

  it("arrive: the commit is scheduled after the store's time", () => {
    const t = setup();
    t.handle("operation", 0, { op: 0 });
    t.handle("arrive", 30, { op: 0, attempt: 1 });
    expect(t.last("commit")).toMatchObject({
      at: 150,
      payload: { op: 0, attempt: 1, sawExisting: false, failed: false },
    });
  });

  it("arrive with the store out: answered at once as rejected, nothing committed", () => {
    const t = setup({ responseLoss: 0 });
    t.fault("outage", "store");
    t.handle("operation", 0, { op: 0 });
    t.handle("arrive", 30, { op: 0, attempt: 1 });
    expect(t.last("response")).toMatchObject({
      payload: { result: "rejected" },
    });
    expect(t.scheduled.some((draft) => draft.type === "commit")).toBe(false);
  });

  it("commit: inserts a row and answers with it", () => {
    const t = setup({ responseLoss: 0 });
    t.handle("operation", 0, { op: 0 });
    t.handle("commit", 150, {
      op: 0,
      attempt: 1,
      sawExisting: false,
      failed: false,
    });
    expect(t.state.rows.get(0)).toEqual([1]);
    expect(t.last("response")).toMatchObject({
      at: 180,
      payload: { result: "ok", rowId: 1, replayed: false },
    });
  });

  it("commit that fails: rolled back, answered with an error", () => {
    const t = setup({ responseLoss: 0 });
    t.handle("operation", 0, { op: 0 });
    t.handle("commit", 150, { op: 0, attempt: 1, failed: true });
    expect(t.state.rows.size).toBe(0);
    expect(t.last("response")).toMatchObject({ payload: { result: "failed" } });
  });

  it("commit then a lost response: the row stays, the answer never comes", () => {
    const t = setup({ responseLoss: 50 });
    t.draws["response-path-loss"] = 0.1;
    t.handle("operation", 0, { op: 0 });
    t.handle("commit", 150, {
      op: 0,
      attempt: 1,
      sawExisting: false,
      failed: false,
    });
    expect(t.state.rows.get(0)).toEqual([1]);
    expect(t.scheduled.some((draft) => draft.type === "response")).toBe(false);
    expect(t.metrics()).toMatchObject({
      lostResponses: 1,
      committedRows: 1,
      inFlight: 1,
    });
  });

  it.each([
    ["none", [1, 2], 2, false],
    ["check-then-insert", [1], 1, true],
    ["unique-key", [1], 1, true],
  ] as const)(
    "a retry's commit after the first committed, with %s protection",
    (protection, rows, committed, replayed) => {
      const t = setup({ protection, responseLoss: 0 });
      t.handle("operation", 0, { op: 0 });
      t.handle("commit", 150, {
        op: 0,
        attempt: 1,
        sawExisting: false,
        failed: false,
      });
      // The retry arrives after the row exists, so check-then-insert sees it.
      t.handle("arrive", 830, { op: 0, attempt: 2 });
      const commit = t.last("commit");
      t.handle("commit", commit.at, commit.payload as object);
      expect(t.state.rows.get(0)).toEqual(rows);
      expect(t.metrics().committedRows).toBe(committed);
      expect(t.last("response").payload).toMatchObject({
        replayed,
        rowId: replayed ? 1 : 2,
      });
    },
  );

  it("check-then-insert races when two attempts are in flight together; the unique key doesn't", () => {
    for (const [protection, rows] of [
      ["check-then-insert", [1, 2]],
      ["unique-key", [1]],
    ] as const) {
      const t = setup({ protection, responseLoss: 0 });
      t.handle("operation", 0, { op: 0 });
      // Both attempts read before either commits (a slow store).
      t.handle("arrive", 30, { op: 0, attempt: 1 });
      t.handle("arrive", 830, { op: 0, attempt: 2 });
      t.handle("commit", 1_150, {
        op: 0,
        attempt: 1,
        sawExisting: false,
        failed: false,
      });
      const second = t.last("commit");
      t.handle("commit", 1_160, second.payload as object);
      expect(t.state.rows.get(0), protection).toEqual(rows);
    }
  });

  it("response: the client takes the answer for its current attempt and cancels its timeout", () => {
    const t = setup();
    t.handle("operation", 0, { op: 0 });
    const timeout = t.last("timeout");
    t.state.rows.set(0, [1]);
    t.handle("response", 180, {
      op: 0,
      attempt: 1,
      result: "ok",
      rowId: 1,
      replayed: false,
    });
    expect(t.cancelled).toEqual([timeout.id]);
    expect(t.metrics()).toMatchObject({
      succeeded: 1,
      inFlight: 0,
      mismatchedReplays: 0,
    });
  });

  it("response to an abandoned attempt is ignored", () => {
    const t = setup();
    t.handle("operation", 0, { op: 0 });
    t.handle("timeout", 800, { op: 0, attempt: 1 }); // retry: attempt 2 is current
    t.state.rows.set(0, [1]);
    t.handle("response", 900, { op: 0, attempt: 1, result: "ok", rowId: 1 });
    expect(t.metrics()).toMatchObject({ succeeded: 0, inFlight: 1 });
    expect(t.state.counts.lateResponses).toBe(1);
  });

  it("response naming a row other than the operation's first counts as a mismatch", () => {
    const t = setup();
    t.handle("operation", 0, { op: 0 });
    t.state.rows.set(0, [1, 2]);
    t.handle("response", 180, {
      op: 0,
      attempt: 1,
      result: "ok",
      rowId: 2,
      replayed: false,
    });
    expect(t.metrics()).toMatchObject({
      succeeded: 1,
      mismatchedReplays: 1,
      duplicateRows: 1,
    });
  });

  it("an error answer is retried within the budget, then the operation fails", () => {
    const t = setup({ retryBudget: 1 });
    t.handle("operation", 0, { op: 0 });
    t.handle("response", 100, { op: 0, attempt: 1, result: "failed" });
    expect(t.metrics()).toMatchObject({ retries: 1, inFlight: 1 });
    t.handle("response", 300, { op: 0, attempt: 2, result: "rejected" });
    expect(t.metrics()).toMatchObject({ failed: 1, inFlight: 0 });
  });

  it("timeout: retry with the same key within the budget, then give up with the outcome unknown", () => {
    const t = setup({ retryBudget: 1 });
    t.handle("operation", 0, { op: 0 });
    t.handle("timeout", 800, { op: 0, attempt: 1 });
    expect(t.last("arrive").payload).toMatchObject({ op: 0, attempt: 2 });
    t.state.rows.set(0, [1]); // the first attempt had committed after all
    t.handle("timeout", 1_600, { op: 0, attempt: 2 });
    expect(t.metrics()).toMatchObject({
      gaveUp: 1,
      unconfirmedCommits: 1,
      attemptsTimedOut: 2,
      retries: 1,
    });
  });

  it("a stale timeout for an older attempt does nothing", () => {
    const t = setup();
    t.handle("operation", 0, { op: 0 });
    t.handle("timeout", 800, { op: 0, attempt: 1 });
    const before = t.scheduled.length;
    t.handle("timeout", 800, { op: 0, attempt: 1 });
    expect(t.scheduled.length).toBe(before);
  });
});

describe("phantom-post model: the pilot's experiment", () => {
  const DURATION = 40_000;
  function run(controls: ControlValues, faults: FaultPolicy[] = [], seed = 11) {
    const r = new SimulationRun(model, {
      seed,
      durationMs: DURATION,
      controls,
      faults,
    });
    r.runToEnd();
    expect(r.status).toBe("completed");
    return r;
  }

  // "Commit then lose the first response": every response in the first
  // operation's first half-second is lost, then the network recovers.
  const loseFirstResponse: FaultPolicy[] = [
    {
      id: "lose-first",
      type: "response-loss",
      target: "response-path",
      atMs: 0,
      durationMs: 500,
      params: { percent: 100 },
    },
  ];

  it("counterexample: without protection, the retry commits a second row", () => {
    const r = run({ protection: "none", responseLoss: 0 }, loseFirstResponse);
    expect(r.metrics()).toMatchObject({
      duplicateRows: 1,
      lostResponses: 1,
      retries: 1,
      mismatchedReplays: 1,
    });
  });

  it("passing: with a unique key, the retry gets the original row back", () => {
    const r = run(
      { protection: "unique-key", responseLoss: 0 },
      loseFirstResponse,
    );
    expect(r.metrics()).toMatchObject({
      duplicateRows: 0,
      lostResponses: 1,
      retries: 1,
      replayed: 1,
      mismatchedReplays: 0,
    });
  });

  it("at the lab defaults, unprotected retries pile up duplicates; the unique key removes all of them", () => {
    const none = run({});
    const unique = run({ protection: "unique-key" });
    expect(none.metrics().duplicateRows).toBeGreaterThan(0);
    expect(unique.metrics()).toMatchObject({
      duplicateRows: 0,
      mismatchedReplays: 0,
    });
    expect(unique.metrics().lostResponses).toBe(none.metrics().lostResponses);
  });

  it("check-then-insert holds while the store is fast, and races once commits outlast the timeout", () => {
    const slowStore: FaultPolicy[] = [
      {
        id: "slow-store",
        type: "latency",
        target: "store",
        atMs: 0,
        durationMs: null,
        params: { extraMs: 1_000 },
      },
    ];
    expect(
      run({ protection: "check-then-insert" }).metrics().duplicateRows,
    ).toBe(0);
    expect(
      run({ protection: "check-then-insert" }, slowStore).metrics()
        .duplicateRows,
    ).toBeGreaterThan(0);
    expect(
      run({ protection: "unique-key" }, slowStore).metrics().duplicateRows,
    ).toBe(0);
  });

  it("a timeout doesn't mean nothing happened: given-up operations can still have committed", () => {
    const r = run({
      protection: "unique-key",
      retryBudget: 0,
      responseLoss: 50,
    });
    expect(r.metrics().gaveUp).toBeGreaterThan(0);
    expect(r.metrics().unconfirmedCommits).toBeGreaterThan(0);
  });

  it("property: the unique key keeps at most one row per operation, whatever the faults and seed", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const faults: FaultPolicy[] = [
        {
          id: "slow",
          type: "latency",
          target: "store",
          atMs: (seed * 997) % 20_000,
          durationMs: 5_000,
          params: { extraMs: 50 * (1 + (seed % 30)) },
        },
        {
          id: "lossy",
          type: "response-loss",
          target: "response-path",
          atMs: (seed * 613) % 30_000,
          durationMs: 8_000,
          params: { percent: 5 * (1 + (seed % 20)) },
        },
        {
          id: "flaky",
          type: "errors",
          target: "store",
          atMs: (seed * 389) % 30_000,
          durationMs: 4_000,
          params: { percent: 50 },
        },
      ];
      const r = run({ protection: "unique-key", retryBudget: 3 }, faults, seed);
      const state = r.modelStateForTests as PhantomState;
      for (const [op, rows] of state.rows)
        expect(rows.length, `seed ${seed}, operation ${op}`).toBe(1);
      expect(r.metrics().mismatchedReplays, `seed ${seed}`).toBe(0);
    }
  });

  it("is deterministic for the same seed, settings and faults", () => {
    const a = run({ protection: "check-then-insert" }, loseFirstResponse);
    const b = run({ protection: "check-then-insert" }, loseFirstResponse);
    expect(a.record()).toEqual(b.record());
    expect(a.samples).toEqual(b.samples);
  });
});
