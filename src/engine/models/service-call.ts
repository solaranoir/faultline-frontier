import type {
  ControlValues,
  MetricSpec,
  ModelContext,
  SimulationModel,
} from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import {
  serviceCall,
  serviceFaultTypes,
  type CallOutcome,
} from "./shared/service";

/**
 * Service calls under failure (#103, P4-03-05/06): a client sends a steady
 * stream of requests, and each one calls two independent services, Alpha
 * and Bravo. It's the 7.4 building block for "what does the caller see?",
 * and the model the fault-isolation property is tested on.
 *
 * Event table:
 * | Event      | Priority | When                        | Effect |
 * |------------|----------|-----------------------------|--------|
 * | `request`  | dispatch | every 1000/rate ms          | one call per service; the next request |
 * | `response` | response | call latency later          | frees the service slot; settles the call unless lost |
 * | `timeout`  | timeout  | the client timeout later    | a still-waiting call has timed out |
 *
 * A call is rejected at once when its service is out (outage) or already
 * has `capacity` calls in progress. A response at the exact deadline beats
 * the timeout. A lost response still frees the service: the work happened.
 *
 * Initial state: no calls, both services idle, the first request at 0 ms.
 */

export const SERVICES = ["alpha", "bravo"] as const;
export type Service = (typeof SERVICES)[number];

type EventType = "request" | "response" | "timeout";
type Payload = {
  request: number;
  service?: Service;
  result?: "ok" | "failed";
  lost?: boolean;
};
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Call = { outcome: CallOutcome; timeoutId: string | null };

type ServiceState = {
  busy: number;
  calls: Map<number, Call>;
  counts: Record<Exclude<CallOutcome, "in-flight">, number>;
};

export type ServiceCallState = {
  controls: ControlValues;
  nextRequest: number;
  services: Record<Service, ServiceState>;
};

const EVENT_PRIORITY = {
  request: PRIORITY.dispatch,
  response: PRIORITY.response,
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

function settle(
  service: ServiceState,
  request: number,
  outcome: Exclude<CallOutcome, "in-flight">,
): void {
  const call = service.calls.get(request);
  if (!call || call.outcome !== "in-flight") return;
  call.outcome = outcome;
  service.counts[outcome]++;
}

function startCall(
  state: ServiceCallState,
  name: Service,
  request: number,
  context: Context,
): void {
  const service = state.services[name];
  const fate = serviceCall(
    context.faults(name),
    { baseLatencyMs: Number(state.controls.baseLatencyMs) },
    (aspect) => context.draw(aspect, `${name}:${request}`),
  );
  const call: Call = { outcome: "in-flight", timeoutId: null };
  service.calls.set(request, call);

  if (
    fate.result === "rejected" ||
    service.busy >= Number(state.controls.capacity)
  ) {
    settle(service, request, "rejected");
    return;
  }
  service.busy++;
  schedule(context, "response", context.now + fate.latencyMs, {
    request,
    service: name,
    result: fate.result,
    lost: fate.responseLost,
  });
  call.timeoutId = schedule(
    context,
    "timeout",
    context.now + Number(state.controls.timeoutMs),
    {
      request,
      service: name,
    },
  );
}

const metrics: MetricSpec[] = SERVICES.flatMap((name) => {
  const label = name === "alpha" ? "Alpha" : "Bravo";
  return [
    {
      id: `${name}Succeeded`,
      label: `${label}: succeeded`,
      unit: "calls",
      description: "Answered successfully in time.",
    },
    {
      id: `${name}Failed`,
      label: `${label}: failed`,
      unit: "calls",
      description: "Answered with an error in time.",
    },
    {
      id: `${name}Rejected`,
      label: `${label}: rejected`,
      unit: "calls",
      description: "Turned away at once: an outage or no free slot.",
    },
    {
      id: `${name}TimedOut`,
      label: `${label}: timed out`,
      unit: "calls",
      description:
        "No answer by the client's deadline, including lost responses.",
    },
    {
      id: `${name}InFlight`,
      label: `${label}: in flight`,
      unit: "calls",
      description: "Sent and still waiting for an answer.",
    },
    {
      id: `${name}SuccessRate`,
      label: `${label}: success rate`,
      unit: "%",
      description:
        "Succeeded calls as a share of settled calls (in-flight calls excluded). No data until a call settles.",
      denominator: "settled calls: succeeded, failed, rejected and timed out",
    },
  ];
});

export const serviceCallModel: SimulationModel<
  ServiceCallState,
  EventType,
  Payload
> = {
  id: "service-call",
  version: 1,

  controls: [
    {
      id: "requestRate",
      label: "Requests per second",
      kind: "range",
      min: 1,
      max: 20,
      step: 1,
      unit: "req/s",
      default: 5,
    },
    {
      id: "baseLatencyMs",
      label: "Normal service time",
      kind: "range",
      min: 20,
      max: 500,
      step: 10,
      unit: "ms",
      default: 100,
    },
    {
      id: "timeoutMs",
      label: "Client timeout",
      kind: "range",
      min: 100,
      max: 2_000,
      step: 50,
      unit: "ms",
      default: 400,
    },
    {
      id: "capacity",
      label: "Calls each service handles at once",
      kind: "range",
      min: 1,
      max: 20,
      step: 1,
      unit: "calls",
      default: 5,
    },
  ],

  metrics,

  targets: [
    { id: "alpha", label: "Service Alpha" },
    { id: "bravo", label: "Service Bravo" },
  ],

  faultTypes: serviceFaultTypes({
    latency: ["alpha", "bravo"],
    errors: ["alpha", "bravo"],
    responseLoss: ["alpha", "bravo"],
    outage: ["alpha", "bravo"],
  }),

  init(context, controls) {
    const fresh = (): ServiceState => ({
      busy: 0,
      calls: new Map(),
      counts: { succeeded: 0, failed: 0, rejected: 0, "timed-out": 0 },
    });
    schedule(context, "request", 0, { request: 0 });
    return {
      controls,
      nextRequest: 0,
      services: { alpha: fresh(), bravo: fresh() },
    };
  },

  handle(state, event: Event, context) {
    const { request, service: name } = event.payload;
    switch (event.type) {
      case "request": {
        state.nextRequest = request + 1;
        for (const service of SERVICES)
          startCall(state, service, request, context);
        const gap = Math.max(
          1,
          Math.round(1_000 / Number(state.controls.requestRate)),
        );
        schedule(context, "request", event.at + gap, { request: request + 1 });
        return;
      }
      case "response": {
        const service = state.services[name!];
        service.busy--;
        if (event.payload.lost) return; // the work happened; the client never hears
        const call = service.calls.get(request);
        if (call?.outcome !== "in-flight") return;
        if (call.timeoutId) context.cancel(call.timeoutId);
        settle(
          service,
          request,
          event.payload.result === "ok" ? "succeeded" : "failed",
        );
        return;
      }
      case "timeout": {
        settle(state.services[name!], request, "timed-out");
        return;
      }
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state) {
    const values: Record<string, number | null> = {};
    for (const name of SERVICES) {
      const { counts, calls } = state.services[name];
      let inFlight = 0;
      for (const call of calls.values())
        if (call.outcome === "in-flight") inFlight++;
      const settled =
        counts.succeeded +
        counts.failed +
        counts.rejected +
        counts["timed-out"];
      values[`${name}Succeeded`] = counts.succeeded;
      values[`${name}Failed`] = counts.failed;
      values[`${name}Rejected`] = counts.rejected;
      values[`${name}TimedOut`] = counts["timed-out"];
      values[`${name}InFlight`] = inFlight;
      values[`${name}SuccessRate`] =
        settled === 0
          ? null
          : Math.round((counts.succeeded / settled) * 1000) / 10;
    }
    return values;
  },
};

/** Every call's outcome, by service and request: for tests of isolation. */
export function callOutcomes(
  state: ServiceCallState,
  service: Service,
): [number, CallOutcome][] {
  return [...state.services[service].calls].map(([request, call]) => [
    request,
    call.outcome,
  ]);
}
