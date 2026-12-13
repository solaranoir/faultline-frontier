import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { randomStream } from "../random";
import { SimulationRun } from "../run";
import type { ScheduledEvent } from "../scheduler";
import { fakeContext } from "./model-testing";
import {
  retryDelayMs,
  retryStampedeModel as model,
  type RetryState,
} from "./retry-stampede";

function setup(values: ControlValues = {}) {
  const harness = fakeContext<string, never>(0);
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
  const of = (type: string) =>
    harness.scheduled.filter((draft) => draft.type === type);
  const fire = (draft: (typeof harness.scheduled)[number]) =>
    handle(draft.type, draft.at, draft.payload as object);
  return {
    ...harness,
    state,
    handle,
    of,
    fire,
    metrics: () => model.measure(state, harness.context.now),
  };
}

describe("retryDelayMs (the lesson's retry_delay)", () => {
  it("immediate is 0; exponential doubles from 0.5 s and caps at 30 s", () => {
    expect(retryDelayMs("immediate", 3, () => 0.5)).toBe(0);
    expect(
      [1, 2, 3, 4, 7, 10].map((n) => retryDelayMs("exponential", n, () => 0.5)),
    ).toEqual([500, 1_000, 2_000, 4_000, 30_000, 30_000]);
  });

  it("full jitter is a point between 0 and the exponential cap", () => {
    expect(retryDelayMs("jitter", 3, () => 0)).toBe(0);
    expect(retryDelayMs("jitter", 3, () => 0.25)).toBe(500);
    expect(retryDelayMs("jitter", 3, () => 0.999)).toBeLessThan(2_000);
  });
});

describe("retry-stampede transitions", () => {
  it("arrival: the first attempt goes to a free worker, with a timeout; the next request is scheduled", () => {
    const t = setup({ requestRate: 50, timeoutMs: 1_000 });
    t.handle("arrival", 0, { request: 0 });
    expect(t.state.inService.size).toBe(1);
    expect(t.of("serviceDone")).toHaveLength(1);
    expect(t.of("timeout")).toEqual([
      expect.objectContaining({
        at: 1_000,
        payload: { request: 0, attempt: 1 },
      }),
    ]);
    expect(t.of("arrival")).toEqual([
      expect.objectContaining({ at: 20, payload: { request: 1 } }),
    ]);
  });

  it("with every worker busy an attempt waits in the queue; with the queue full it is rejected", () => {
    const t = setup({ workers: 1, queueLimit: 10 });
    for (let request = 0; request <= 11; request++)
      t.handle("arrival", request, { request });
    expect(t.state.inService.size).toBe(1);
    expect(t.state.queue).toHaveLength(10);
    expect(t.of("rejected")).toEqual([
      expect.objectContaining({ payload: { request: 11, attempt: 1 } }),
    ]);
  });

  it("serviceDone: a success ends the request, cancels its timeout and starts the next queued attempt", () => {
    const t = setup({ workers: 1 });
    t.handle("arrival", 0, { request: 0 });
    t.handle("arrival", 10, { request: 1 });
    t.fire(t.of("serviceDone")[0]);
    expect(t.state.requests[0].outcome).toBe("succeeded");
    expect(t.cancelled).toEqual([t.of("timeout")[0].id]);
    expect(t.state.inService.size).toBe(1);
    expect(t.state.queue).toHaveLength(0);
  });

  it("a failed answer schedules a retry after the policy's delay", () => {
    const t = setup({ policy: "exponential" });
    t.fault("errors", "service", { percent: 100 });
    t.handle("arrival", 0, { request: 0 });
    t.fire(t.of("serviceDone")[0]);
    expect(t.metrics().failed).toBe(1);
    const done = t.of("serviceDone")[0].at;
    expect(t.of("retry")).toEqual([
      expect.objectContaining({ at: done + 500, payload: { request: 0 } }),
    ]);
  });

  it("a request gives up after 1 + the retry limit attempts", () => {
    const t = setup({ policy: "immediate", retryLimit: 1 });
    t.fault("errors", "service", { percent: 100 });
    t.handle("arrival", 0, { request: 0 });
    t.fire(t.of("serviceDone")[0]);
    t.fire(t.of("retry")[0]);
    t.fire(t.of("serviceDone")[1]);
    expect(t.state.requests[0]).toMatchObject({
      attempts: 2,
      outcome: "gave-up",
    });
    expect(t.of("retry")).toHaveLength(1);
  });

  it("timeout: the client abandons the attempt and retries; the abandoned work still uses a worker", () => {
    const t = setup({ policy: "immediate", timeoutMs: 200 });
    t.fault("latency", "service", { extraMs: 400 });
    t.handle("arrival", 0, { request: 0 });
    t.fire(t.of("timeout")[0]);
    expect(t.metrics().timedOut).toBe(1);
    expect([...t.state.inService][0].abandoned).toBe(true);
    t.fire(t.of("retry")[0]);
    expect(t.state.inService.size).toBe(2);
    const first = t.of("serviceDone")[0];
    t.fire(first);
    expect(t.metrics().wastedWorkMs).toBe(first.at);
    expect(t.state.requests[0].outcome).toBe("pending"); // the late answer was for attempt 1
  });

  it("a stale timeout, for an attempt already answered, changes nothing", () => {
    const t = setup();
    t.handle("arrival", 0, { request: 0 });
    t.fire(t.of("serviceDone")[0]);
    t.fire(t.of("timeout")[0]);
    expect(t.metrics()).toMatchObject({ timedOut: 0, succeeded: 1 });
  });

  it("an outage rejects new attempts at once", () => {
    const t = setup();
    t.fault("outage", "service");
    t.handle("arrival", 0, { request: 0 });
    expect(t.state.inService.size).toBe(0);
    t.fire(t.of("rejected")[0]);
    expect(t.metrics().rejected).toBe(1);
    expect(t.of("retry")).toHaveLength(1);
  });

  it("an outage starting fails every queued and in-service attempt at the same moment", () => {
    const t = setup({ workers: 1, policy: "immediate" });
    t.handle("arrival", 0, { request: 0 });
    t.handle("arrival", 10, { request: 1 });
    t.context.now = 50;
    model.onFault!(
      t.state,
      {
        id: "d",
        type: "outage",
        target: "service",
        params: {},
        sinceMs: 50,
        untilMs: null,
      },
      "active",
      t.context as never,
    );
    expect(t.state.inService.size + t.state.queue.length).toBe(0);
    expect(t.metrics().failed).toBe(2);
    expect(t.of("retry").map((d) => d.at)).toEqual([50, 50]);
    t.fire(t.of("serviceDone")[0]); // the cut-off completion is ignored
    expect(t.metrics().succeeded).toBe(0);
  });

  it("peak load counts attempts arriving in fixed 100 ms windows", () => {
    const t = setup();
    for (const [request, at] of [
      [0, 0],
      [1, 40],
      [2, 99],
      [3, 100],
    ])
      t.handle("arrival", at, { request });
    expect(t.metrics()).toMatchObject({ peakLoad: 3, peakAtMs: 0 });
  });
});

describe("retry-stampede experiment", () => {
  // A brownout then a short outage: the failure every client sees at once.
  const brownout: FaultPolicy[] = [
    {
      id: "slow",
      type: "latency",
      target: "service",
      atMs: 3_000,
      durationMs: 2_000,
      params: { extraMs: 400 },
    },
    {
      id: "down",
      type: "outage",
      target: "service",
      atMs: 5_000,
      durationMs: 1_000,
      params: {},
    },
  ];

  function run(
    controls: ControlValues,
    seed = 9,
    faults = brownout,
    durationMs = 20_000,
  ) {
    const r = new SimulationRun(model, {
      seed,
      durationMs,
      controls,
      faults,
    });
    r.runToEnd();
    return r;
  }

  it("immediate retries (counterexample) hit the service with a peak twice the backoff's", () => {
    const immediate = run({ policy: "immediate" }).metrics();
    const backoff = run({ policy: "jitter" }).metrics();
    expect(immediate.peakAtMs).toBe(5_000);
    expect(Number(immediate.peakLoad)).toBeGreaterThan(
      1.5 * Number(backoff.peakLoad),
    );
    expect(Number(immediate.gaveUp)).toBeGreaterThan(
      2 * Number(backoff.gaveUp),
    );
  });

  it("bounded exponential backoff with jitter (passing) lowers the peak across seeds", () => {
    for (const seed of [1, 2, 3, 17, 40]) {
      const immediate = run({ policy: "immediate" }, seed).metrics();
      const jitter = run({ policy: "jitter" }, seed).metrics();
      expect(Number(jitter.peakLoad), `seed ${seed}`).toBeLessThan(
        Number(immediate.peakLoad),
      );
    }
  });

  it("property: no request makes more than 1 + the retry limit attempts; nothing is lost", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = randomStream(seed, "retry");
      const pick = <T>(options: T[]) =>
        options[Math.floor(random() * options.length)];
      const controls = {
        policy: pick(["immediate", "exponential", "jitter"]),
        retryLimit: Math.floor(random() * 6),
        requestRate: 10 * (1 + Math.floor(random() * 20)),
        workers: 1 + Math.floor(random() * 20),
        serviceMs: 20 + 10 * Math.floor(random() * 49),
        queueLimit: 10 * Math.floor(random() * 21),
        timeoutMs: 200 + 100 * Math.floor(random() * 49),
      };
      const faults: FaultPolicy[] = [
        {
          id: "down",
          type: "outage",
          target: "service",
          atMs: Math.floor(random() * 10_000),
          durationMs: 1 + Math.floor(random() * 5_000),
          params: {},
        },
        {
          id: "err",
          type: "errors",
          target: "service",
          atMs: Math.floor(random() * 10_000),
          durationMs: 5_000,
          params: { percent: 5 * (1 + Math.floor(random() * 20)) },
        },
      ];
      const r = run(controls, seed, faults, 10_000);
      const m = r.metrics();
      const label = `seed ${seed}: ${JSON.stringify(controls)}`;
      // The busiest settings can reach the engine's event budget: an explicit
      // stop, never an error. The invariants hold wherever the run stops.
      expect(["completed", "budget-exhausted"], label).toContain(r.status);
      expect(m.maxAttemptsPerRequest, label).toBeLessThanOrEqual(
        1 + controls.retryLimit,
      );
      const state = r.modelStateForTests as RetryState;
      const pending = state.requests.filter(
        (request) => request.outcome === "pending",
      ).length;
      expect(Number(m.succeeded) + Number(m.gaveUp) + pending, label).toBe(
        m.requests,
      );
      expect(state.inService.size, label).toBeLessThanOrEqual(controls.workers);
      expect(state.queue.length, label).toBeLessThanOrEqual(
        controls.queueLimit,
      );
    }
  });

  it("is deterministic", () => {
    expect(run({ policy: "jitter" }).record()).toEqual(
      run({ policy: "jitter" }).record(),
    );
  });
});
