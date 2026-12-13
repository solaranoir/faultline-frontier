import type { TopologySpec } from "../topology";
import { exponentialMs } from "../random";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import type { ScheduledEvent } from "../scheduler";

/**
 * The Overloaded Outpost (#40): clients send requests to a pool of workers
 * behind a bounded queue. Each client waits CLIENT_TIMEOUT_MS for an answer,
 * then gives up and may retry. Work the server finishes after the client
 * gave up is wasted.
 *
 * Event priorities follow the 7.4 engine proposal: responses (10) before
 * timeouts (20) before new work (30), so a response at the exact deadline
 * wins.
 */

export const CLIENT_TIMEOUT_MS = 1_000;
/** Service time: a fixed floor plus an exponential tail (mean 200 ms). */
export const SERVICE_FLOOR_MS = 150;
export const SERVICE_TAIL_MEAN_MS = 50;
/** About the 95th percentile service time: the least time left worth starting. */
export const MIN_TIME_LEFT_MS = SERVICE_FLOOR_MS + 3 * SERVICE_TAIL_MEAN_MS;
export const MAX_ATTEMPTS = 3;
export const BACKOFF_BASE_MS = 250;
const LATENCY_WINDOW_MS = 10_000;

type Attempt = {
  requestId: number;
  attempt: number;
  firstSentAt: number;
  sentAt: number;
};

type Payload = Attempt | null;
type EventType = "arrival" | "complete" | "timeout" | "retry";
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type State = {
  controls: ControlValues;
  queue: Attempt[];
  busy: number;
  nextRequestId: number;
  /** Attempts the client is still waiting on, keyed `${requestId}:${attempt}`. */
  waiting: Set<string>;
  latencies: { atMs: number; ms: number }[];
  counts: {
    requests: number;
    attempts: number;
    succeeded: number;
    failed: number;
    rejected: number;
    timedOut: number;
    wasted: number;
    dropped: number;
    retries: number;
  };
};

const key = (attempt: Attempt) => `${attempt.requestId}:${attempt.attempt}`;

function num(controls: ControlValues, id: string): number {
  return Number(controls[id]);
}

function scheduleArrival(state: State, context: Context): void {
  const rate = num(state.controls, "requestRate");
  const gap = exponentialMs(context.random("arrivals"), 1_000 / rate);
  context.schedule({ at: context.now + gap, priority: 30, type: "arrival", payload: null });
}

function startService(state: State, attempt: Attempt, context: Context): void {
  state.busy++;
  const duration =
    SERVICE_FLOOR_MS + exponentialMs(context.random("service"), SERVICE_TAIL_MEAN_MS);
  context.schedule({ at: context.now + duration, priority: 10, type: "complete", payload: attempt });
}

/** The client gives up on this attempt: retry or fail the request. */
function giveUp(state: State, attempt: Attempt, context: Context): void {
  state.waiting.delete(key(attempt));
  const policy = state.controls.retryPolicy;

  if (policy === "none" || attempt.attempt >= MAX_ATTEMPTS) {
    state.counts.failed++;
    return;
  }

  const delay =
    policy === "immediate"
      ? 0
      : Math.round(
          context.random("backoff")() * BACKOFF_BASE_MS * 2 ** (attempt.attempt - 1)
        );
  const next: Attempt = { ...attempt, attempt: attempt.attempt + 1, sentAt: context.now + delay };
  state.counts.retries++;
  context.schedule({ at: context.now + delay, priority: 30, type: "retry", payload: next });
}

function send(state: State, attempt: Attempt, context: Context): void {
  state.counts.attempts++;
  state.waiting.add(key(attempt));

  if (state.busy < num(state.controls, "workers")) {
    startService(state, attempt, context);
  } else if (state.queue.length < num(state.controls, "queueCapacity")) {
    state.queue.push(attempt);
  } else {
    // Queue full: a fast rejection, like a 503.
    state.counts.rejected++;
    giveUp(state, attempt, context);
    return;
  }

  context.schedule({
    at: context.now + CLIENT_TIMEOUT_MS,
    priority: 20,
    type: "timeout",
    payload: attempt,
  });
}

function pullNext(state: State, context: Context): void {
  while (state.busy < num(state.controls, "workers") && state.queue.length > 0) {
    const attempt = state.queue.shift()!;
    if (state.controls.dropExpired === "yes") {
      const waiting = state.waiting.has(key(attempt));
      const timeLeft = attempt.sentAt + CLIENT_TIMEOUT_MS - context.now;
      if (!waiting || timeLeft < MIN_TIME_LEFT_MS) {
        // It cannot finish before the client gives up: skip the work and,
        // if the client is still waiting, tell it now instead of at timeout.
        state.counts.dropped++;
        if (waiting) giveUp(state, attempt, context);
        continue;
      }
    }
    startService(state, attempt, context);
  }
}

function percentile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const rank = Math.ceil((q / 100) * sorted.length);
  return sorted[Math.max(rank, 1) - 1];
}

/** What the lab workspace draws (#87). Presentation only: runs never read it. */
const OVERLOADED_OUTPOST_TOPOLOGY: TopologySpec = {
  description: "Clients send requests into a bounded queue. Workers take requests from the queue in order and reply. A client that waits too long gives up and may retry, which sends another request into the queue.",
  width: 760,
  height: 210,
  nodes: [
    { id: "clients", label: "Clients", kind: "client", x: 90, y: 90, metrics: ["retries", "timedOut"] },
    { id: "queue", label: "Bounded queue", kind: "queue", x: 290, y: 90, metrics: ["queueDepth", "rejected", "dropped"] },
    { id: "workers", label: "Worker pool", kind: "worker", x: 490, y: 90, metrics: ["activeWorkers", "wasted"] },
    { id: "answers", label: "Answers", kind: "outcome", x: 680, y: 90, metrics: ["succeeded", "failed", "p99", "successRate"] },
  ],
  edges: [
    { from: "clients", to: "queue", label: "request", kind: "normal" },
    { from: "queue", to: "workers", label: "next", kind: "normal" },
    { from: "workers", to: "answers", label: "reply", kind: "normal" },
    { from: "answers", to: "clients", label: "timed out: retry", kind: "retry", via: [[680, 175], [90, 175]] },
  ],
};

export const overloadedOutpostModel: SimulationModel<State, EventType, Payload> = {
  id: "overloaded-outpost",
  version: 1,

  controls: [
    {
      id: "requestRate",
      label: "Incoming requests",
      kind: "range",
      min: 5,
      max: 60,
      step: 5,
      unit: "req/s",
      default: 20,
    },
    {
      id: "workers",
      label: "Workers",
      kind: "range",
      min: 1,
      max: 12,
      step: 1,
      unit: "workers",
      default: 6,
    },
    {
      id: "queueCapacity",
      label: "Queue capacity",
      kind: "range",
      min: 0,
      max: 200,
      step: 10,
      unit: "requests",
      default: 50,
    },
    {
      id: "retryPolicy",
      label: "Client retries",
      kind: "choice",
      options: [
        { value: "none", label: "No retries" },
        { value: "immediate", label: "Retry immediately" },
        { value: "backoff", label: "Exponential backoff with jitter" },
      ],
      default: "immediate",
    },
    {
      id: "dropExpired",
      label: "Skip work that cannot finish in time",
      kind: "choice",
      options: [
        { value: "no", label: "No: process every queued request" },
        { value: "yes", label: "Yes: drop requests that would finish after the client gives up" },
      ],
      default: "no",
    },
  ],

  metrics: [
    { id: "queueDepth", label: "Queue depth", unit: "requests", description: "Requests waiting for a worker." },
    { id: "activeWorkers", label: "Busy workers", unit: "workers", description: "Workers processing a request right now." },
    { id: "p50", label: "p50 latency", unit: "ms", description: "Median time to a successful answer, last 10 s." },
    { id: "p99", label: "p99 latency", unit: "ms", description: "99th percentile time to a successful answer, last 10 s." },
    { id: "succeeded", label: "Succeeded", unit: "requests", description: "Requests answered before the client gave up.", outcome: "succeeded" },
    { id: "failed", label: "Failed", unit: "requests", description: "Requests that gave up after their last attempt.", outcome: "failed" },
    { id: "rejected", label: "Rejected (queue full)", unit: "attempts", description: "Attempts turned away because the queue was full.", outcome: "rejected" },
    { id: "timedOut", label: "Timed out", unit: "attempts", description: "Attempts the client stopped waiting for after 1 s.", outcome: "timed-out" },
    { id: "retries", label: "Retries sent", unit: "attempts", description: "Extra attempts made by clients." },
    { id: "wasted", label: "Wasted work", unit: "requests", description: "Requests the server finished after the client gave up." },
    { id: "dropped", label: "Skipped", unit: "requests", description: "Queued requests skipped because they could not finish in time." },
    { id: "successRate", label: "Success rate", unit: "%", description: "Succeeded out of finished requests.", denominator: "finished requests: succeeded and failed" },
  ],

  topology: OVERLOADED_OUTPOST_TOPOLOGY,
  init(context, controls) {
    const state: State = {
      controls,
      queue: [],
      busy: 0,
      nextRequestId: 0,
      waiting: new Set(),
      latencies: [],
      counts: {
        requests: 0,
        attempts: 0,
        succeeded: 0,
        failed: 0,
        rejected: 0,
        timedOut: 0,
        wasted: 0,
        dropped: 0,
        retries: 0,
      },
    };
    scheduleArrival(state, context);
    return state;
  },

  handle(state, event: Event, context) {
    switch (event.type) {
      case "arrival": {
        state.counts.requests++;
        const id = state.nextRequestId++;
        send(state, { requestId: id, attempt: 1, firstSentAt: event.at, sentAt: event.at }, context);
        scheduleArrival(state, context);
        return;
      }
      case "retry":
        send(state, event.payload!, context);
        return;
      case "complete": {
        state.busy--;
        const attempt = event.payload!;
        if (state.waiting.delete(key(attempt))) {
          state.counts.succeeded++;
          state.latencies.push({ atMs: event.at, ms: event.at - attempt.firstSentAt });
        } else {
          state.counts.wasted++;
        }
        pullNext(state, context);
        return;
      }
      case "timeout": {
        const attempt = event.payload!;
        if (!state.waiting.has(key(attempt))) return; // already answered
        state.counts.timedOut++;
        giveUp(state, attempt, context);
        return;
      }
    }
  },

  applyControls(state, controls, context) {
    state.controls = controls;
    // More workers can start on queued work now; a smaller queue keeps
    // what it already holds and simply accepts nothing new until it drains.
    pullNext(state, context);
  },

  measure(state, now) {
    const recent = state.latencies.filter((sample) => sample.atMs > now - LATENCY_WINDOW_MS);
    if (recent.length < state.latencies.length) {
      state.latencies = recent; // keep the window bounded
    }
    const sorted = recent.map((sample) => sample.ms).sort((a, b) => a - b);
    const finished = state.counts.succeeded + state.counts.failed;

    return {
      queueDepth: state.queue.length,
      activeWorkers: state.busy,
      p50: percentile(sorted, 50),
      p99: percentile(sorted, 99),
      succeeded: state.counts.succeeded,
      failed: state.counts.failed,
      rejected: state.counts.rejected,
      timedOut: state.counts.timedOut,
      retries: state.counts.retries,
      wasted: state.counts.wasted,
      dropped: state.counts.dropped,
      successRate: finished === 0 ? null : Math.round((state.counts.succeeded / finished) * 1000) / 10,
    };
  },
};
