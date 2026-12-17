import { combine, type ActiveFault, type FaultTypeSpec } from "../faults";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { serviceCall } from "./shared/service";

/**
 * The Silent Outpost (#103, P4-03-11; pilot `silent-outpost`, lesson
 * `green-dashboard`, The Last Outpost): the dashboard's average is green
 * while users feel a slow tail. One dependency is slow for a few calls; the
 * learner inspects traces to find it, then applies a predefined mitigation.
 *
 * A teaching model. Assumptions, for the model reviewer:
 * - Each request runs the API's own work (10 ms), then calls auth (5 ms),
 *   catalog (20 ms) and ledger (15 ms) in turn, each ±25%. Latency is the
 *   sum. Capacity is ample: no queueing, so the tail comes only from the
 *   dependencies.
 * - The hidden cause is a scenario fault, `slow-tail`, scheduled by the
 *   lab: a share of calls to one dependency take much longer. It is
 *   concealed: the learner view must not name it before the reveal (an
 *   export may). No metric names it either; the per-dependency breakdown
 *   appears only once the learner inspects traces.
 * - A request is good if it succeeded within 300 ms. The objective is 99%
 *   good; burn rate = the bad share ÷ the 1% budget, over a short (5 s) and
 *   a long (30 s) window, in fixed 1 s buckets.
 * - Percentiles are nearest-rank over requests finished in the last 10 s.
 * - Mitigations:
 *   - more API workers: no effect, since capacity was never the problem;
 *   - timeout and fallback on one dependency: a call that takes longer than
 *     100 ms is cut off there and answered from the fallback (degraded, but
 *     a success).
 * - The post-mitigation window starts when the mitigation last changed
 *   and runs to the end; the objectives are judged over every request that
 *   started in it.
 *
 * Event table:
 * | Event      | Priority | Effect |
 * |------------|----------|--------|
 * | `arrival`  | dispatch | a request starts its API work; the next request |
 * | `spanDone` | response | one span ends: call the next dependency, or finish the request |
 *
 * Targets `auth`, `catalog`, `ledger`: `slow-tail` (concealed, scheduled
 * only) and `errors`.
 * Initial state: no requests; the first arrives at 0 ms.
 */

export const DEPENDENCIES = ["auth", "catalog", "ledger"] as const;
export type Dependency = (typeof DEPENDENCIES)[number];
export const API_MS = 10;
export const DEPENDENCY_MS: Record<Dependency, number> = {
  auth: 5,
  catalog: 20,
  ledger: 15,
};
export const THRESHOLD_MS = 300;
export const OBJECTIVE_GOOD_PERCENT = 99;
export const FALLBACK_TIMEOUT_MS = 100;
export const SHORT_WINDOW_S = 5;
export const LONG_WINDOW_S = 30;
export const PERCENTILE_WINDOW_MS = 10_000;

type EventType = "arrival" | "spanDone";
/** `span` is -1 for the API's own work, else an index into DEPENDENCIES. */
type Payload = {
  request: number;
  span?: number;
  ok?: boolean;
  fallback?: boolean;
};
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Request = {
  startedAt: number;
  spans: number[];
  ok: boolean;
  degraded: boolean;
};
type Finished = {
  at: number;
  latencyMs: number;
  good: boolean;
  spans: number[];
};
type Tally = { good: number; bad: number };

export type OutpostState = {
  controls: ControlValues;
  inFlight: Map<number, Request>;
  recent: Finished[];
  buckets: Map<number, Tally>;
  totals: Tally & { failed: number; degraded: number; latencyMsSum: number };
  mitigation: {
    key: string;
    sinceMs: number | null;
    latencies: number[];
  } & Tally;
};

const EVENT_PRIORITY = {
  arrival: PRIORITY.dispatch,
  spanDone: PRIORITY.response,
} as const;

function schedule(
  context: Context,
  type: EventType,
  at: number,
  payload: Payload,
): void {
  context.schedule({ at, priority: EVENT_PRIORITY[type], type, payload });
}

/** Nearest-rank percentile: the value at rank ⌈p/100 × n⌉ of the sorted list. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

function mitigationKey(controls: ControlValues): string {
  return controls.mitigation === "fallback"
    ? `fallback:${controls.mitigationTarget}`
    : String(controls.mitigation);
}

function startSpan(
  state: OutpostState,
  index: number,
  span: number,
  context: Context,
): void {
  const dependency = DEPENDENCIES[span];
  const faults = context.faults(dependency);
  const draw = (aspect: string) =>
    context.draw(`${dependency}-${aspect}`, String(index));
  const fate = serviceCall(
    faults,
    { baseLatencyMs: DEPENDENCY_MS[dependency] },
    draw,
  );
  const tails = faults.filter(
    (fault: ActiveFault) => fault.type === "slow-tail",
  );
  const slow =
    tails.length > 0 &&
    draw("tail") < combine.independentPercent(tails, "percent");
  let latencyMs =
    fate.latencyMs +
    (slow
      ? Math.max(...tails.map((fault) => Number(fault.params.extraMs)))
      : 0);
  let fallback = false;
  const { controls } = state;
  if (
    controls.mitigation === "fallback" &&
    controls.mitigationTarget === dependency &&
    latencyMs > FALLBACK_TIMEOUT_MS
  ) {
    latencyMs = FALLBACK_TIMEOUT_MS;
    fallback = true;
  }
  schedule(context, "spanDone", context.now + latencyMs, {
    request: index,
    span,
    ok: fallback || fate.result === "ok",
    fallback,
  });
}

function finish(state: OutpostState, index: number, context: Context): void {
  const request = state.inFlight.get(index)!;
  state.inFlight.delete(index);
  const latencyMs = context.now - request.startedAt;
  const good = request.ok && latencyMs <= THRESHOLD_MS;
  const { totals, mitigation } = state;
  if (good) totals.good++;
  else totals.bad++;
  if (!request.ok) totals.failed++;
  if (request.degraded) totals.degraded++;
  totals.latencyMsSum += latencyMs;

  const second = Math.floor(context.now / 1_000);
  const bucket = state.buckets.get(second) ?? { good: 0, bad: 0 };
  if (good) bucket.good++;
  else bucket.bad++;
  state.buckets.set(second, bucket);

  state.recent.push({ at: context.now, latencyMs, good, spans: request.spans });
  while (
    state.recent.length > 0 &&
    state.recent[0].at <= context.now - PERCENTILE_WINDOW_MS
  )
    state.recent.shift();

  if (mitigation.sinceMs !== null && request.startedAt >= mitigation.sinceMs) {
    if (good) mitigation.good++;
    else mitigation.bad++;
    mitigation.latencies.push(latencyMs);
  }
}

function burnRate(
  state: OutpostState,
  now: number,
  windowS: number,
): number | null {
  const last = Math.floor(now / 1_000);
  let good = 0;
  let bad = 0;
  for (let second = last - windowS + 1; second <= last; second++) {
    const bucket = state.buckets.get(second);
    if (bucket) {
      good += bucket.good;
      bad += bucket.bad;
    }
  }
  if (good + bad === 0) return null;
  return (
    Math.round(
      ((bad / (good + bad)) * 100 * 100) / (100 - OBJECTIVE_GOOD_PERCENT),
    ) / 100
  );
}

export const silentOutpostModel: SimulationModel<
  OutpostState,
  EventType,
  Payload
> = {
  id: "silent-outpost",
  version: 1,

  controls: [
    {
      id: "requestRate",
      label: "Requests per second",
      kind: "range",
      min: 10,
      max: 200,
      step: 10,
      unit: "req/s",
      default: 50,
    },
    {
      id: "inspect",
      label: "What you are looking at",
      kind: "choice",
      options: [
        { value: "dashboard", label: "The dashboard" },
        { value: "traces", label: "The dashboard and request traces" },
      ],
      default: "dashboard",
    },
    {
      id: "mitigation",
      label: "Mitigation",
      kind: "choice",
      options: [
        { value: "none", label: "None" },
        { value: "workers", label: "Add API workers" },
        { value: "fallback", label: "Timeout and fallback on one dependency" },
      ],
      default: "none",
    },
    {
      id: "mitigationTarget",
      label: "Dependency for the timeout and fallback",
      kind: "choice",
      options: DEPENDENCIES.map((id) => ({
        value: id,
        label: id[0].toUpperCase() + id.slice(1),
      })),
      default: "auth",
    },
  ],

  metrics: [
    {
      id: "requests",
      label: "Requests finished",
      unit: "requests",
      description: "Requests that got an answer.",
    },
    {
      id: "meanMs",
      label: "Mean latency",
      unit: "ms",
      description: "All finished requests. No data before the first.",
    },
    {
      id: "p50Ms",
      label: "p50 latency",
      unit: "ms",
      description: "Nearest-rank, last 10 s.",
    },
    {
      id: "p95Ms",
      label: "p95 latency",
      unit: "ms",
      description: "Nearest-rank, last 10 s.",
    },
    {
      id: "p99Ms",
      label: "p99 latency",
      unit: "ms",
      description: "Nearest-rank, last 10 s.",
    },
    {
      id: "overThresholdPercent",
      label: "Over 300 ms",
      unit: "%",
      description:
        "Share of requests in the last 10 s slower than the 300 ms threshold.",
      denominator: "requests that finished in the last 10 s",
    },
    {
      id: "goodPercent",
      label: "Good requests",
      unit: "%",
      description: "Succeeded within 300 ms, of all finished. Objective: 99%.",
      denominator: "every finished request",
    },
    {
      id: "burnRateShort",
      label: "Burn rate, 5 s",
      unit: "×",
      description:
        "Bad share ÷ the 1% budget, last 5 s. 1× spends the budget exactly.",
    },
    {
      id: "burnRateLong",
      label: "Burn rate, 30 s",
      unit: "×",
      description: "Bad share ÷ the 1% budget, last 30 s.",
    },
    {
      id: "failed",
      label: "Failed requests",
      unit: "requests",
      description: "A dependency answered with an error.",
    },
    {
      id: "degraded",
      label: "Answered from fallback",
      unit: "requests",
      description: "A call was cut off and the fallback used.",
    },
    {
      id: "traceApiMs",
      label: "Slowest trace: API work",
      unit: "ms",
      description:
        "Spans of the slowest request in the last 10 s. Shown once you inspect traces.",
    },
    ...DEPENDENCIES.map((id) => ({
      id: `trace${id[0].toUpperCase()}${id.slice(1)}Ms`,
      label: `Slowest trace: ${id}`,
      unit: "ms",
      description: "Shown once you inspect traces.",
    })),
    {
      id: "mitigatedAtMs",
      label: "Mitigation applied at",
      unit: "ms",
      description: "When the current mitigation started. No data without one.",
    },
    {
      id: "postP99Ms",
      label: "p99 since the mitigation",
      unit: "ms",
      description: "Every request started since. No data without one.",
    },
    {
      id: "postGoodPercent",
      label: "Good since the mitigation",
      unit: "%",
      description: "Every request started since. No data without one.",
      denominator: "requests started since the mitigation",
    },
    {
      id: "objectivesMet",
      label: "Objectives met since the mitigation",
      unit: "",
      description:
        "1 if p99 ≤ 300 ms and at least 99% good, over the whole post-mitigation window.",
    },
  ],

  targets: DEPENDENCIES.map((id) => ({
    id,
    label: id[0].toUpperCase() + id.slice(1),
  })),

  faultTypes: [
    {
      id: "slow-tail",
      label: "Slow tail",
      description:
        "A share of calls to this dependency take much longer. The scenario's hidden cause.",
      targets: [...DEPENDENCIES],
      params: [
        {
          id: "percent",
          label: "Calls affected",
          kind: "range",
          min: 1,
          max: 50,
          step: 1,
          unit: "%",
          default: 3,
        },
        {
          id: "extraMs",
          label: "Extra time",
          kind: "range",
          min: 100,
          max: 5_000,
          step: 100,
          unit: "ms",
          default: 800,
        },
      ],
      overlap: {
        kind: "combine",
        rule: "Chances combine independently, 1 − Π(1 − p); a slow call takes the largest extra time.",
      },
      mutability: { scheduled: true, runtime: false },
      concealed: true,
    },
    {
      id: "errors",
      label: "Errors",
      description: "A share of calls fail.",
      targets: [...DEPENDENCIES],
      params: [
        {
          id: "percent",
          label: "Calls failing",
          kind: "range",
          min: 1,
          max: 100,
          step: 1,
          unit: "%",
          default: 5,
        },
      ],
      overlap: { kind: "combine", rule: "Independent chances: 1 − Π(1 − p)." },
      mutability: { scheduled: true, runtime: true },
    },
  ] satisfies FaultTypeSpec[],

  init(context, controls) {
    schedule(context, "arrival", 0, { request: 0 });
    const key = mitigationKey(controls);
    return {
      controls,
      inFlight: new Map(),
      recent: [],
      buckets: new Map(),
      totals: { good: 0, bad: 0, failed: 0, degraded: 0, latencyMsSum: 0 },
      mitigation: {
        key,
        sinceMs: key === "none" ? null : 0,
        latencies: [],
        good: 0,
        bad: 0,
      },
    };
  },

  handle(state, event: Event, context) {
    const index = event.payload.request;
    switch (event.type) {
      case "arrival": {
        state.inFlight.set(index, {
          startedAt: event.at,
          spans: [],
          ok: true,
          degraded: false,
        });
        schedule(context, "spanDone", event.at + API_MS, {
          request: index,
          span: -1,
          ok: true,
          fallback: false,
        });
        schedule(
          context,
          "arrival",
          event.at +
            Math.max(1, Math.round(1_000 / Number(state.controls.requestRate))),
          {
            request: index + 1,
          },
        );
        return;
      }

      case "spanDone": {
        const request = state.inFlight.get(index)!;
        const span = event.payload.span!;
        const started =
          request.startedAt +
          request.spans.reduce((total, ms) => total + ms, 0);
        request.spans.push(event.at - started);
        if (event.payload.fallback) request.degraded = true;
        if (!event.payload.ok) {
          request.ok = false; // the request fails at its first failed call
          finish(state, index, context);
          return;
        }
        if (span + 1 < DEPENDENCIES.length)
          startSpan(state, index, span + 1, context);
        else finish(state, index, context);
        return;
      }
    }
  },

  applyControls(state, controls, context) {
    state.controls = controls;
    const key = mitigationKey(controls);
    if (key === state.mitigation.key) return;
    state.mitigation = {
      key,
      sinceMs: key === "none" ? null : context.now,
      latencies: [],
      good: 0,
      bad: 0,
    };
  },

  measure(state, now) {
    const { totals, mitigation } = state;
    const finished = totals.good + totals.bad;
    const latencies = state.recent.map((entry) => entry.latencyMs);
    const traces = state.controls.inspect === "traces";
    const slowest = state.recent.reduce<Finished | null>(
      (worst, entry) =>
        !worst || entry.latencyMs > worst.latencyMs ? entry : worst,
      null,
    );
    const span = (i: number) =>
      traces && slowest ? (slowest.spans[i] ?? null) : null;
    const postTotal = mitigation.good + mitigation.bad;
    const postP99 = percentile(mitigation.latencies, 99);
    const postGood =
      postTotal === 0
        ? null
        : Math.round((mitigation.good / postTotal) * 10_000) / 100;
    return {
      requests: finished,
      meanMs:
        finished === 0 ? null : Math.round(totals.latencyMsSum / finished),
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
      p99Ms: percentile(latencies, 99),
      overThresholdPercent:
        latencies.length === 0
          ? null
          : Math.round(
              (latencies.filter((ms) => ms > THRESHOLD_MS).length /
                latencies.length) *
                10_000,
            ) / 100,
      goodPercent:
        finished === 0
          ? null
          : Math.round((totals.good / finished) * 10_000) / 100,
      burnRateShort: burnRate(state, now, SHORT_WINDOW_S),
      burnRateLong: burnRate(state, now, LONG_WINDOW_S),
      failed: totals.failed,
      degraded: totals.degraded,
      traceApiMs: span(0),
      traceAuthMs: span(1),
      traceCatalogMs: span(2),
      traceLedgerMs: span(3),
      mitigatedAtMs: mitigation.sinceMs,
      postP99Ms: postP99,
      postGoodPercent: postGood,
      objectivesMet:
        postP99 === null || postGood === null
          ? null
          : postP99 <= THRESHOLD_MS && postGood >= OBJECTIVE_GOOD_PERCENT
            ? 1
            : 0,
    };
  },
};
