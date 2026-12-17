import { describe, expect, it } from "vitest";

import type { FaultPolicy } from "../faults";
import { validateControls, type ControlValues } from "../model";
import { keyedDraw, randomStream } from "../random";
import { SimulationRun } from "../run";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { fakeContext } from "./model-testing";
import {
  callOutcomes,
  serviceCallModel as model,
  type ServiceCallState,
} from "./service-call";

type Context = ReturnType<
  typeof fakeContext<"request" | "response" | "timeout", never>
>;

const controls = validateControls(model.controls, {});

function setup(now = 0) {
  const harness = fakeContext<"request" | "response" | "timeout", never>(
    now,
  ) as unknown as Context;
  const state = model.init(harness.context as never, controls);
  harness.scheduled.length = 0;
  return { ...harness, state };
}

function event(
  type: "request" | "response" | "timeout",
  at: number,
  payload: object,
): ScheduledEvent<never, never> {
  return { type, at, priority: 0, payload, sequence: 0, id: "e" } as never;
}

describe("service-call model: transitions", () => {
  it("starts with no calls and the first request at 0 ms", () => {
    const harness = fakeContext(0);
    const state = model.init(harness.context as never, controls);
    expect(state.services.alpha.calls.size).toBe(0);
    expect(harness.scheduled).toMatchObject([
      {
        type: "request",
        at: 0,
        priority: PRIORITY.dispatch,
        payload: { request: 0 },
      },
    ]);
    expect(model.measure(state, 0).alphaSuccessRate).toBeNull();
  });

  it("request: one call per service, a response and a timeout each, and the next request", () => {
    const { context, scheduled, state } = setup();
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    expect(
      scheduled.map((draft) => [draft.type, draft.at, draft.priority]),
    ).toEqual([
      ["response", 100, PRIORITY.response],
      ["timeout", 400, PRIORITY.timeout],
      ["response", 100, PRIORITY.response],
      ["timeout", 400, PRIORITY.timeout],
      ["request", 200, PRIORITY.dispatch],
    ]);
    expect(model.measure(state, 0)).toMatchObject({
      alphaInFlight: 1,
      bravoInFlight: 1,
    });
  });

  it("response: settles a waiting call as succeeded and cancels its timeout", () => {
    const { context, scheduled, cancelled, state } = setup();
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    const timeoutId = scheduled[1].id;
    model.handle(
      state,
      event("response", 100, {
        request: 0,
        service: "alpha",
        result: "ok",
        lost: false,
      }),
      context as never,
    );
    expect(cancelled).toEqual([timeoutId]);
    expect(model.measure(state, 100)).toMatchObject({
      alphaSucceeded: 1,
      alphaInFlight: 0,
      alphaSuccessRate: 100,
      bravoInFlight: 1,
    });
  });

  it("response with an error: failed, not timed out", () => {
    const { context, state } = setup();
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    model.handle(
      state,
      event("response", 100, {
        request: 0,
        service: "alpha",
        result: "failed",
        lost: false,
      }),
      context as never,
    );
    expect(model.measure(state, 100)).toMatchObject({
      alphaFailed: 1,
      alphaSucceeded: 0,
    });
  });

  it("a lost response frees the service but leaves the caller waiting until it times out", () => {
    const { context, state } = setup();
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    model.handle(
      state,
      event("response", 100, {
        request: 0,
        service: "alpha",
        result: "ok",
        lost: true,
      }),
      context as never,
    );
    expect(state.services.alpha.busy).toBe(0);
    expect(model.measure(state, 100)).toMatchObject({
      alphaInFlight: 1,
      alphaSucceeded: 0,
    });
    model.handle(
      state,
      event("timeout", 400, { request: 0, service: "alpha" }),
      context as never,
    );
    expect(model.measure(state, 400)).toMatchObject({
      alphaTimedOut: 1,
      alphaInFlight: 0,
    });
  });

  it("timeout: a call still waiting times out; a settled one is untouched", () => {
    const { context, state } = setup();
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    model.handle(
      state,
      event("response", 100, {
        request: 0,
        service: "bravo",
        result: "ok",
        lost: false,
      }),
      context as never,
    );
    model.handle(
      state,
      event("timeout", 400, { request: 0, service: "bravo" }),
      context as never,
    );
    model.handle(
      state,
      event("timeout", 400, { request: 0, service: "alpha" }),
      context as never,
    );
    expect(model.measure(state, 400)).toMatchObject({
      bravoSucceeded: 1,
      bravoTimedOut: 0,
      alphaTimedOut: 1,
    });
  });

  it("an outage rejects at once, without using a slot", () => {
    const { context, scheduled, fault, state } = setup();
    fault("outage", "alpha");
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    expect(model.measure(state, 0)).toMatchObject({
      alphaRejected: 1,
      alphaInFlight: 0,
      bravoInFlight: 1,
    });
    expect(state.services.alpha.busy).toBe(0);
    expect(
      scheduled.filter(
        (draft) => (draft.payload as { service?: string })?.service === "alpha",
      ),
    ).toEqual([]);
  });

  it("a full service rejects at once (fast rejection, not a slow failure)", () => {
    const { context, state } = setup();
    state.controls = validateControls(model.controls, { capacity: 1 });
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    model.handle(state, event("request", 50, { request: 1 }), context as never);
    expect(model.measure(state, 50)).toMatchObject({
      alphaRejected: 1,
      alphaInFlight: 1,
      bravoRejected: 1,
    });
  });

  it("a latency fault delays only its own service", () => {
    const { context, scheduled, fault, state } = setup();
    fault("latency", "alpha", { extraMs: 1_000 });
    model.handle(state, event("request", 0, { request: 0 }), context as never);
    expect(
      scheduled
        .filter((draft) => draft.type === "response")
        .map((draft) => draft.at),
    ).toEqual([1_100, 100]);
  });
});

describe("service-call model: runs", () => {
  function run(faults: FaultPolicy[] = [], seed = 3, extra = {}) {
    const r = new SimulationRun(model, {
      seed,
      durationMs: 20_000,
      faults,
      controls: extra,
    });
    r.runToEnd();
    return r;
  }

  it("is deterministic and healthy without faults", () => {
    const a = run();
    expect(a.record().traceHash).toBe(run().record().traceHash);
    expect(a.metrics()).toMatchObject({
      alphaSuccessRate: 100,
      bravoSuccessRate: 100,
      alphaRejected: 0,
    });
  });

  it("a response at the exact deadline beats the timeout", () => {
    // 300 ms of added latency on a 100 ms (±25%) service, against a 400 ms
    // timeout. Recompute each Alpha call's keyed latency to find the calls
    // that land exactly on the deadline: every one of them must succeed.
    const seed = 3;
    const r = run(
      [
        {
          id: "slow",
          type: "latency",
          target: "alpha",
          atMs: 0,
          durationMs: null,
          params: { extraMs: 300 },
        },
      ],
      seed,
    );
    const outcomes = new Map(
      callOutcomes(r.modelStateForTests as ServiceCallState, "alpha"),
    );
    const onDeadline = [...outcomes.keys()].filter(
      (request) =>
        Math.round(
          100 * (0.75 + 0.5 * keyedDraw(seed, "latency", `alpha:${request}`)),
        ) +
          300 ===
        400,
    );
    expect(onDeadline.length).toBeGreaterThan(0);
    for (const request of onDeadline)
      expect(outcomes.get(request), `request ${request}`).toBe("succeeded");
    expect(r.metrics().alphaTimedOut).toBeGreaterThan(0);
  });

  it("property: faults on Alpha never change a single Bravo call", () => {
    const types = ["latency", "errors", "response-loss", "outage"];
    for (let seed = 1; seed <= 60; seed++) {
      const random = randomStream(seed, "isolation");
      const count = 1 + Math.floor(random() * 4);
      const faults: FaultPolicy[] = Array.from(
        { length: count },
        (_, index) => {
          const type = types[Math.floor(random() * types.length)];
          const params: ControlValues =
            type === "latency"
              ? { extraMs: 50 * (1 + Math.floor(random() * 40)) }
              : type === "outage"
                ? {}
                : { percent: 5 * (1 + Math.floor(random() * 20)) };
          return {
            id: `f${index}`,
            type,
            target: "alpha",
            atMs: Math.floor(random() * 15_000),
            durationMs:
              random() < 0.2 ? null : 1 + Math.floor(random() * 5_000),
            params,
          };
        },
      );
      const baseline = run([], seed);
      const faulted = run(faults, seed);
      const bravo = (r: SimulationRun) =>
        callOutcomes(r.modelStateForTests as ServiceCallState, "bravo");
      expect(bravo(faulted), `seed ${seed}: ${JSON.stringify(faults)}`).toEqual(
        bravo(baseline),
      );
    }
  });
});
