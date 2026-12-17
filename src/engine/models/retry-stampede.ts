import type { ControlValues, ModelContext, SimulationModel } from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { REJECT_MS, serviceCall, serviceFaultTypes } from "./shared/service";

/**
 * The Retry Stampede (#103, P4-03-10; pilot `retry-stampede`, lesson
 * `retries-and-shutdown`, Breaker Ridge): clients call a service with a
 * fixed number of workers and a bounded queue, and retry what fails.
 *
 * A teaching model. Assumptions, for the model reviewer:
 * - Capacity: `workers` attempts in service at once, each taking the
 *   service time (±25%); up to `queueLimit` more wait in a FIFO queue. An
 *   attempt that finds the queue full is rejected at once (a 503).
 * - Timeout semantics: the client stops waiting at `timeoutMs` and may
 *   retry, but the abandoned attempt stays queued or in service and still
 *   uses a worker. That time is "wasted work".
 * - An outage rejects new attempts at once, and when it starts every
 *   queued and in-service attempt fails at the same moment, which is how
 *   real failures synchronize clients.
 * - Retry delay after attempt n (the lesson's `retry_delay`): immediate
 *   (0 ms); exponential, min(30 s, 0.5 s × 2^(n−1)); or full jitter, a
 *   keyed random point between 0 and that cap. No universal claim that
 *   jitter wins: the fixtures show one scenario.
 * - A request makes at most 1 + `retryLimit` attempts, then gives up.
 * - Load is counted in fixed 100 ms windows of attempts arriving at the
 *   service, from 0 ms.
 *
 * Event table:
 * | Event           | Priority | Effect |
 * |-----------------|----------|--------|
 * | `arrival`       | dispatch | a new logical request: its first attempt; the next request |
 * | `retry`         | dispatch | the request's next attempt |
 * | `serviceDone`   | response | a worker finishes: the client gets the answer unless it gave up on that attempt; the next queued attempt starts |
 * | `rejected`      | response | a rejected attempt's answer reaches the client |
 * | `timeout`       | timeout  | the client abandons its current attempt: retry or give up |
 *
 * Target: `service` (outage, latency, errors).
 * Initial state: idle workers, an empty queue, the first request at 0 ms.
 */

export const WINDOW_MS = 100;

type EventType = "arrival" | "retry" | "serviceDone" | "rejected" | "timeout";
type Payload = {
  request: number;
  attempt?: number;
  ok?: boolean;
  incarnation?: number;
};
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Attempt = {
  request: number;
  n: number;
  latencyMs: number;
  ok: boolean;
  abandoned: boolean;
};
type Request = {
  attempts: number;
  outcome: "pending" | "succeeded" | "gave-up";
  timeoutId: string | null;
  waiting: boolean;
};

export type RetryState = {
  controls: ControlValues;
  requests: Request[];
  queue: Attempt[];
  inService: Set<Attempt>;
  incarnation: number;
  windows: Map<number, number>;
  counts: {
    attempts: number;
    timedOut: number;
    rejected: number;
    failed: number;
    wastedWorkMs: number;
    maxAttemptsPerRequest: number;
    peak: number;
    peakAtMs: number | null;
  };
};

const EVENT_PRIORITY = {
  arrival: PRIORITY.dispatch,
  retry: PRIORITY.dispatch,
  serviceDone: PRIORITY.response,
  rejected: PRIORITY.response,
  timeout: PRIORITY.timeout,
} as const;

function schedule(
  context: Context,
  type: EventType,
  at: number,
  payload: Payload,
): string {
  return context.schedule({
    at,
    priority: EVENT_PRIORITY[type],
    type,
    payload,
  });
}

/** The lesson's retry_delay, in milliseconds, after attempt `n` failed. */
export function retryDelayMs(
  policy: string,
  n: number,
  draw: () => number,
): number {
  if (policy === "immediate") return 0;
  const cap = Math.min(30_000, 500 * 2 ** (n - 1));
  return policy === "jitter" ? Math.floor(draw() * cap) : cap;
}

function startService(
  state: RetryState,
  attempt: Attempt,
  context: Context,
): void {
  state.inService.add(attempt);
  schedule(context, "serviceDone", context.now + attempt.latencyMs, {
    request: attempt.request,
    attempt: attempt.n,
    ok: attempt.ok,
    incarnation: state.incarnation,
  });
}

function send(state: RetryState, index: number, context: Context): void {
  const request = state.requests[index];
  const n = ++request.attempts;
  request.waiting = true;
  state.counts.attempts++;
  state.counts.maxAttemptsPerRequest = Math.max(
    state.counts.maxAttemptsPerRequest,
    n,
  );

  const window = Math.floor(context.now / WINDOW_MS);
  const load = (state.windows.get(window) ?? 0) + 1;
  state.windows.set(window, load);
  if (load > state.counts.peak) {
    state.counts.peak = load;
    state.counts.peakAtMs = window * WINDOW_MS;
  }

  request.timeoutId = schedule(
    context,
    "timeout",
    context.now + Number(state.controls.timeoutMs),
    { request: index, attempt: n },
  );
  const fate = serviceCall(
    context.faults("service"),
    { baseLatencyMs: Number(state.controls.serviceMs) },
    (aspect) => context.draw(aspect, `${index}:${n}`),
  );
  const attempt: Attempt = {
    request: index,
    n,
    latencyMs: fate.latencyMs,
    ok: fate.result === "ok",
    abandoned: false,
  };
  if (
    fate.result === "rejected" ||
    (state.inService.size >= Number(state.controls.workers) &&
      state.queue.length >= Number(state.controls.queueLimit))
  ) {
    schedule(context, "rejected", context.now + REJECT_MS, {
      request: index,
      attempt: n,
    });
    return;
  }
  if (state.inService.size < Number(state.controls.workers))
    startService(state, attempt, context);
  else state.queue.push(attempt);
}

/** The client's current attempt ended badly: retry within the limit, or give up. */
function retryOrGiveUp(
  state: RetryState,
  index: number,
  context: Context,
): void {
  const request = state.requests[index];
  request.waiting = false;
  if (request.attempts >= 1 + Number(state.controls.retryLimit)) {
    request.outcome = "gave-up";
    return;
  }
  const delay = retryDelayMs(
    String(state.controls.policy),
    request.attempts,
    () => context.draw("jitter", `${index}:${request.attempts}`),
  );
  schedule(context, "retry", context.now + delay, { request: index });
}

/** The answer for attempt `n` reaches the client. */
function answer(
  state: RetryState,
  index: number,
  n: number,
  ok: boolean,
  context: Context,
): void {
  const request = state.requests[index];
  if (
    request.outcome !== "pending" ||
    request.attempts !== n ||
    !request.waiting
  )
    return;
  if (request.timeoutId) context.cancel(request.timeoutId);
  request.timeoutId = null;
  if (ok) {
    request.waiting = false;
    request.outcome = "succeeded";
    return;
  }
  retryOrGiveUp(state, index, context);
}

export const retryStampedeModel: SimulationModel<
  RetryState,
  EventType,
  Payload
> = {
  id: "retry-stampede",
  version: 1,

  controls: [
    {
      id: "policy",
      label: "Retry delay",
      kind: "choice",
      options: [
        { value: "immediate", label: "Retry at once" },
        {
          value: "exponential",
          label: "Exponential backoff (0.5 s, 1 s, 2 s …)",
        },
        { value: "jitter", label: "Exponential backoff with full jitter" },
      ],
      default: "immediate",
    },
    {
      id: "retryLimit",
      label: "Retries per request",
      kind: "range",
      min: 0,
      max: 5,
      step: 1,
      unit: "retries",
      default: 3,
    },
    {
      id: "requestRate",
      label: "Requests per second",
      kind: "range",
      min: 10,
      max: 200,
      step: 10,
      unit: "req/s",
      default: 80,
    },
    {
      id: "workers",
      label: "Workers",
      kind: "range",
      min: 1,
      max: 20,
      step: 1,
      unit: "workers",
      default: 10,
    },
    {
      id: "serviceMs",
      label: "Service time",
      kind: "range",
      min: 20,
      max: 500,
      step: 10,
      unit: "ms",
      default: 100,
    },
    {
      id: "queueLimit",
      label: "Queue limit",
      kind: "range",
      min: 0,
      max: 200,
      step: 10,
      unit: "attempts",
      default: 50,
    },
    {
      id: "timeoutMs",
      label: "Client timeout",
      kind: "range",
      min: 200,
      max: 5_000,
      step: 100,
      unit: "ms",
      default: 1_000,
    },
  ],

  metrics: [
    {
      id: "requests",
      label: "Requests",
      unit: "requests",
      description: "Logical requests started.",
    },
    {
      id: "succeeded",
      label: "Succeeded",
      unit: "requests",
      description: "Got a success answer.",
    },
    {
      id: "gaveUp",
      label: "Gave up",
      unit: "requests",
      description: "Used every attempt without success.",
    },
    {
      id: "attempts",
      label: "Attempts",
      unit: "attempts",
      description: "First tries and retries together.",
    },
    {
      id: "amplification",
      label: "Attempts per request",
      unit: "×",
      description: "Attempts ÷ requests. No data before the first request.",
    },
    {
      id: "maxAttemptsPerRequest",
      label: "Most attempts by one request",
      unit: "attempts",
      description: "Never more than 1 + the retry limit.",
    },
    {
      id: "peakLoad",
      label: "Peak load",
      unit: "attempts/100 ms",
      description:
        "The busiest fixed 100 ms window of attempts arriving at the service.",
    },
    {
      id: "peakAtMs",
      label: "Peak at",
      unit: "ms",
      description:
        "Start of the busiest window. No data before the first attempt.",
    },
    {
      id: "timedOut",
      label: "Attempts timed out",
      unit: "attempts",
      description: "Abandoned by the client at its timeout.",
    },
    {
      id: "rejected",
      label: "Attempts rejected",
      unit: "attempts",
      description: "Turned away at once: queue full or an outage.",
    },
    {
      id: "failed",
      label: "Attempts failed",
      unit: "attempts",
      description: "Served, or cut off by an outage, with an error.",
    },
    {
      id: "wastedWorkMs",
      label: "Wasted work",
      unit: "ms",
      description:
        "Worker time spent on attempts the client had already abandoned.",
    },
    {
      id: "queueDepth",
      label: "Queue depth",
      unit: "attempts",
      description: "Attempts waiting for a worker.",
    },
    {
      id: "busyWorkers",
      label: "Busy workers",
      unit: "workers",
      description: "Attempts in service now.",
    },
  ],

  targets: [{ id: "service", label: "The service" }],

  faultTypes: serviceFaultTypes({
    latency: ["service"],
    errors: ["service"],
    outage: ["service"],
  }),

  init(context, controls) {
    schedule(context, "arrival", 0, { request: 0 });
    return {
      controls,
      requests: [],
      queue: [],
      inService: new Set(),
      incarnation: 0,
      windows: new Map(),
      counts: {
        attempts: 0,
        timedOut: 0,
        rejected: 0,
        failed: 0,
        wastedWorkMs: 0,
        maxAttemptsPerRequest: 0,
        peak: 0,
        peakAtMs: null,
      },
    };
  },

  handle(state, event: Event, context) {
    const { request: index, attempt: n } = event.payload;
    switch (event.type) {
      case "arrival": {
        state.requests[index] = {
          attempts: 0,
          outcome: "pending",
          timeoutId: null,
          waiting: false,
        };
        send(state, index, context);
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

      case "retry": {
        if (state.requests[index].outcome === "pending")
          send(state, index, context);
        return;
      }

      case "serviceDone": {
        if (event.payload.incarnation !== state.incarnation) return; // cut off by an outage
        const attempt = [...state.inService].find(
          (a) => a.request === index && a.n === n,
        )!;
        state.inService.delete(attempt);
        if (attempt.abandoned) state.counts.wastedWorkMs += attempt.latencyMs;
        else {
          if (!attempt.ok) state.counts.failed++;
          answer(state, index, n!, attempt.ok, context);
        }
        const next = state.queue.shift();
        if (next) startService(state, next, context);
        return;
      }

      case "rejected": {
        state.counts.rejected++;
        answer(state, index, n!, false, context);
        return;
      }

      case "timeout": {
        const request = state.requests[index];
        if (
          request.outcome !== "pending" ||
          request.attempts !== n ||
          !request.waiting
        )
          return;
        request.timeoutId = null;
        state.counts.timedOut++;
        for (const attempt of [...state.queue, ...state.inService]) {
          if (attempt.request === index && attempt.n === n)
            attempt.abandoned = true;
        }
        retryOrGiveUp(state, index, context);
        return;
      }
    }
  },

  onFault(state, fault, phase, context) {
    if (fault.type !== "outage" || phase !== "active") return;
    // Going down fails everything queued or in service, at the same moment.
    const lost = [...state.inService, ...state.queue];
    state.inService.clear();
    state.queue = [];
    state.incarnation++;
    for (const attempt of lost) {
      if (attempt.abandoned) continue;
      state.counts.failed++;
      answer(state, attempt.request, attempt.n, false, context);
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state) {
    const requests = state.requests.length;
    let succeeded = 0;
    let gaveUp = 0;
    for (const request of state.requests) {
      if (request.outcome === "succeeded") succeeded++;
      else if (request.outcome === "gave-up") gaveUp++;
    }
    const { counts } = state;
    return {
      requests,
      succeeded,
      gaveUp,
      attempts: counts.attempts,
      amplification:
        requests === 0
          ? null
          : Math.round((counts.attempts / requests) * 100) / 100,
      maxAttemptsPerRequest: counts.maxAttemptsPerRequest,
      peakLoad: counts.peak,
      peakAtMs: counts.peakAtMs,
      timedOut: counts.timedOut,
      rejected: counts.rejected,
      failed: counts.failed,
      wastedWorkMs: counts.wastedWorkMs,
      queueDepth: state.queue.length,
      busyWorkers: state.inService.size,
    };
  },
};
