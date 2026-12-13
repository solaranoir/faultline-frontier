import type { ControlValues, ModelContext, SimulationModel } from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { REJECT_MS, serviceCall, serviceFaultTypes } from "./shared/service";

/**
 * The Half-Open Stampede (#103, P4-03-07; pilot `half-open-stampede`,
 * lesson `recovery-stampede`, Breaker Ridge): callers reach a dependency
 * through a circuit breaker. The dependency has an outage, comes back cold,
 * and recovery becomes a workload of its own.
 *
 * A teaching model. Assumptions, for the model reviewer:
 * - Breaker: CLOSED opens after `failureThreshold` consecutive failures;
 *   OPEN rejects at once (fast rejection, never a call) for `cooldownMs`;
 *   then HALF_OPEN. A failed probe reopens it at once. It closes only after
 *   `successesToClose` successful probes. Results that arrive while OPEN
 *   are ignored by the breaker.
 * - Half-open policy: "naive" lets every caller through (the lesson's
 *   NaiveBreaker: every half-open call is a probe); "bounded" admits at most
 *   `probeLimit` probes in flight and rejects everyone else at once
 *   (fail fast, never queued).
 * - Dependency: 100 ms (±25%) per call, a full capacity of 20 concurrent
 *   calls. After an outage or a crash it comes back cold: 2 concurrent
 *   calls, plus one for each success, up to 20. A call that finds it at
 *   capacity fails at once and knocks it over: it is down for 1.5 s, every
 *   call in flight fails, and it comes back cold again.
 * - Callers arrive on a fixed schedule and don't retry, so the stampede
 *   comes from the breaker's admission policy alone.
 *
 * Event table:
 * | Event       | Priority | Effect |
 * |-------------|----------|--------|
 * | `arrive`    | dispatch | the breaker admits (closed, or a probe slot), or rejects at once; the next caller |
 * | `callDone`  | response | the dependency answers: success warms it; the breaker counts the result |
 * | `halfOpen`  | timeout  | the cooldown ends: OPEN → HALF_OPEN (a stale one is cancelled) |
 * | `restarted` | fault    | a crashed dependency is back, cold |
 *
 * An outage fault loses every call in flight when it starts, and leaves the
 * dependency cold when the last one ends.
 *
 * Target: `dependency` (outage, latency, errors). When an outage ends, the
 * dependency comes back cold.
 * Initial state: breaker CLOSED, dependency up at full capacity, the first
 * caller at 0 ms.
 */

export const FULL_CAPACITY = 20;
export const COLD_CAPACITY = 2;
export const RESTART_MS = 1_500;
const DEPENDENCY_MS = 100;

export type BreakerState = "closed" | "open" | "half-open";
const STATE_NUMBER: Record<BreakerState, number> = {
  closed: 0,
  "half-open": 1,
  open: 2,
};

type EventType = "arrive" | "callDone" | "halfOpen" | "restarted";
type Payload = {
  caller?: number;
  probe?: boolean;
  ok?: boolean;
  incarnation?: number;
  epoch?: number;
};
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

export type StampedeState = {
  controls: ControlValues;
  breaker: {
    state: BreakerState;
    consecutiveFailures: number;
    probeSuccesses: number;
    probesInFlight: number;
    cooldownId: string | null;
    /** Counts half-open periods, so a late probe never counts toward a later one. */
    epoch: number;
  };
  dependency: {
    up: boolean;
    capacity: number;
    inFlight: number;
    incarnation: number;
  };
  counts: {
    succeeded: number;
    failed: number;
    rejected: number;
    probes: number;
    failedProbes: number;
    maxProbesInFlight: number;
    reopens: number;
    opens: number;
    closes: number;
    /** Closes with fewer successes than required: zero by construction, kept as evidence. */
    closedEarly: number;
    crashes: number;
  };
};

const EVENT_PRIORITY = {
  arrive: PRIORITY.dispatch,
  callDone: PRIORITY.response,
  halfOpen: PRIORITY.timeout,
  restarted: PRIORITY.fault,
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

function open(state: StampedeState, context: Context): void {
  const { breaker } = state;
  if (breaker.state === "half-open") state.counts.reopens++;
  state.counts.opens++;
  breaker.state = "open";
  breaker.consecutiveFailures = 0;
  breaker.probeSuccesses = 0;
  if (breaker.cooldownId) context.cancel(breaker.cooldownId);
  breaker.cooldownId = schedule(
    context,
    "halfOpen",
    context.now + Number(state.controls.cooldownMs),
    {},
  );
}

function close(state: StampedeState): void {
  const { breaker } = state;
  if (breaker.probeSuccesses < Number(state.controls.successesToClose))
    state.counts.closedEarly++;
  state.counts.closes++;
  breaker.state = "closed";
  breaker.consecutiveFailures = 0;
  breaker.probeSuccesses = 0;
}

function crash(state: StampedeState, context: Context): void {
  const { dependency } = state;
  state.counts.crashes++;
  dependency.up = false;
  dependency.incarnation++; // everything in flight is lost
  dependency.inFlight = 0;
  schedule(context, "restarted", context.now + RESTART_MS, {});
}

/** Send one call to the dependency; its answer comes back as `callDone`. */
function call(
  state: StampedeState,
  caller: number,
  probe: boolean,
  context: Context,
): void {
  const { dependency } = state;
  if (probe) {
    state.counts.probes++;
    state.breaker.probesInFlight++;
    state.counts.maxProbesInFlight = Math.max(
      state.counts.maxProbesInFlight,
      state.breaker.probesInFlight,
    );
  }
  const fate = serviceCall(
    context.faults("dependency"),
    {
      baseLatencyMs: DEPENDENCY_MS,
      errorPercent: Number(state.controls.failureProbability),
    },
    (aspect) => context.draw(aspect, `call:${caller}`),
  );
  const incarnation = dependency.incarnation;
  const epoch = state.breaker.epoch;
  if (fate.result === "rejected" || !dependency.up) {
    schedule(context, "callDone", context.now + REJECT_MS, {
      caller,
      probe,
      ok: false,
      incarnation: -1,
      epoch,
    });
    return;
  }
  if (dependency.inFlight >= dependency.capacity) {
    // Overloaded: this call fails at once and the dependency falls over.
    crash(state, context);
    schedule(context, "callDone", context.now + REJECT_MS, {
      caller,
      probe,
      ok: false,
      incarnation: -1,
      epoch,
    });
    return;
  }
  dependency.inFlight++;
  schedule(context, "callDone", context.now + fate.latencyMs, {
    caller,
    probe,
    ok: fate.result === "ok",
    incarnation,
    epoch,
  });
}

export const halfOpenStampedeModel: SimulationModel<
  StampedeState,
  EventType,
  Payload
> = {
  id: "half-open-stampede",
  version: 1,

  controls: [
    {
      id: "requestRate",
      label: "Callers per second",
      kind: "range",
      min: 10,
      max: 100,
      step: 10,
      unit: "req/s",
      default: 50,
    },
    {
      id: "failureProbability",
      label: "Calls that fail anyway",
      kind: "range",
      min: 0,
      max: 20,
      step: 1,
      unit: "%",
      default: 1,
    },
    {
      id: "failureThreshold",
      label: "Failures in a row to open",
      kind: "range",
      min: 1,
      max: 10,
      step: 1,
      unit: "failures",
      default: 5,
    },
    {
      id: "cooldownMs",
      label: "Cooldown before half-open",
      kind: "range",
      min: 500,
      max: 10_000,
      step: 500,
      unit: "ms",
      default: 2_000,
    },
    {
      id: "halfOpen",
      label: "In half-open",
      kind: "choice",
      options: [
        { value: "naive", label: "Let every caller through (naive)" },
        {
          value: "bounded",
          label: "Admit a fixed number of probes; reject the rest",
        },
      ],
      default: "naive",
    },
    {
      id: "probeLimit",
      label: "Probes in flight at once",
      kind: "range",
      min: 1,
      max: 5,
      step: 1,
      unit: "probes",
      default: 1,
    },
    {
      id: "successesToClose",
      label: "Successful probes to close",
      kind: "range",
      min: 1,
      max: 10,
      step: 1,
      unit: "probes",
      default: 5,
    },
  ],

  metrics: [
    {
      id: "breakerState",
      label: "Breaker state",
      unit: "",
      description: "0 closed, 1 half-open, 2 open.",
    },
    {
      id: "succeeded",
      label: "Calls succeeded",
      unit: "calls",
      description: "Answered successfully by the dependency.",
    },
    {
      id: "failed",
      label: "Calls failed",
      unit: "calls",
      description: "Reached the dependency (or found it down) and failed.",
    },
    {
      id: "rejected",
      label: "Rejected by the breaker",
      unit: "calls",
      description: "Turned away at once without calling the dependency.",
    },
    {
      id: "probes",
      label: "Probes",
      unit: "calls",
      description: "Calls admitted while half-open.",
    },
    {
      id: "maxProbesInFlight",
      label: "Most probes at once",
      unit: "probes",
      description: "The largest number of half-open probes in flight together.",
    },
    {
      id: "failedProbes",
      label: "Failed probes",
      unit: "probes",
      description: "Each one reopens the breaker.",
    },
    {
      id: "reopens",
      label: "Reopened from half-open",
      unit: "times",
      description: "A failed probe sent the breaker back to open.",
    },
    {
      id: "closes",
      label: "Recovered (closed)",
      unit: "times",
      description: "Half-open closed after the required successful probes.",
    },
    {
      id: "closedEarly",
      label: "Closed too early",
      unit: "times",
      description: "Closed with fewer successes than required. Zero by design.",
    },
    {
      id: "crashes",
      label: "Dependency knocked over",
      unit: "times",
      description: "Overloaded while recovering: down 1.5 s, then cold again.",
    },
    {
      id: "dependencyCapacity",
      label: "Dependency capacity",
      unit: "calls",
      description:
        "Concurrent calls it can take now: 2 when cold, up to 20 when warm.",
    },
    {
      id: "successRate",
      label: "Success rate",
      unit: "%",
      description:
        "Succeeded ÷ all callers so far (rejected included). No data before the first answer.",
      denominator: "every caller so far, rejected ones included",
    },
  ],

  targets: [{ id: "dependency", label: "The dependency" }],

  faultTypes: serviceFaultTypes({
    latency: ["dependency"],
    errors: ["dependency"],
    outage: ["dependency"],
  }),

  init(context, controls) {
    schedule(context, "arrive", 0, { caller: 0 });
    return {
      controls,
      breaker: {
        state: "closed",
        consecutiveFailures: 0,
        probeSuccesses: 0,
        probesInFlight: 0,
        cooldownId: null,
        epoch: 0,
      },
      dependency: {
        up: true,
        capacity: FULL_CAPACITY,
        inFlight: 0,
        incarnation: 0,
      },
      counts: {
        succeeded: 0,
        failed: 0,
        rejected: 0,
        probes: 0,
        failedProbes: 0,
        maxProbesInFlight: 0,
        reopens: 0,
        opens: 0,
        closes: 0,
        closedEarly: 0,
        crashes: 0,
      },
    };
  },

  handle(state, event: Event, context) {
    const { breaker, dependency } = state;
    switch (event.type) {
      case "arrive": {
        const caller = event.payload.caller!;
        const gap = Math.max(
          1,
          Math.round(1_000 / Number(state.controls.requestRate)),
        );
        schedule(context, "arrive", event.at + gap, { caller: caller + 1 });
        if (breaker.state === "closed") call(state, caller, false, context);
        else if (breaker.state === "open") state.counts.rejected++;
        else if (
          state.controls.halfOpen === "naive" ||
          breaker.probesInFlight < Number(state.controls.probeLimit)
        ) {
          call(state, caller, true, context);
        } else state.counts.rejected++;
        return;
      }

      case "callDone": {
        const { probe, incarnation, epoch } = event.payload;
        // A call lost in a crash fails, whatever it would have returned.
        const reachedLiveDependency = incarnation === dependency.incarnation;
        const ok = event.payload.ok === true && reachedLiveDependency;
        if (reachedLiveDependency && incarnation !== -1) {
          dependency.inFlight--;
          if (ok)
            dependency.capacity = Math.min(
              FULL_CAPACITY,
              dependency.capacity + 1,
            );
        }
        state.counts[ok ? "succeeded" : "failed"]++;
        if (probe) breaker.probesInFlight--;

        if (breaker.state === "closed") {
          if (ok) breaker.consecutiveFailures = 0;
          else if (
            ++breaker.consecutiveFailures >=
            Number(state.controls.failureThreshold)
          )
            open(state, context);
        } else if (
          breaker.state === "half-open" &&
          probe &&
          epoch === breaker.epoch
        ) {
          if (!ok) {
            state.counts.failedProbes++;
            open(state, context);
          } else if (
            ++breaker.probeSuccesses >= Number(state.controls.successesToClose)
          ) {
            close(state);
          }
        }
        return;
      }

      case "halfOpen": {
        breaker.cooldownId = null;
        if (breaker.state === "open") {
          breaker.state = "half-open";
          breaker.probeSuccesses = 0;
          breaker.epoch++;
        }
        return;
      }

      case "restarted": {
        dependency.up = true;
        dependency.capacity = COLD_CAPACITY;
        return;
      }
    }
  },

  onFault(state, fault, phase, context) {
    if (fault.type !== "outage") return;
    const { dependency } = state;
    if (phase === "active") {
      // Going down loses every call in flight.
      dependency.incarnation++;
      dependency.inFlight = 0;
    } else if (
      !context.faults("dependency").some((other) => other.type === "outage")
    ) {
      // When the last outage ends, the dependency comes back cold.
      dependency.capacity = COLD_CAPACITY;
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state) {
    const { counts } = state;
    const callers = counts.succeeded + counts.failed + counts.rejected;
    return {
      breakerState: STATE_NUMBER[state.breaker.state],
      succeeded: counts.succeeded,
      failed: counts.failed,
      rejected: counts.rejected,
      probes: counts.probes,
      maxProbesInFlight: counts.maxProbesInFlight,
      failedProbes: counts.failedProbes,
      reopens: counts.reopens,
      closes: counts.closes,
      closedEarly: counts.closedEarly,
      crashes: counts.crashes,
      dependencyCapacity: state.dependency.up ? state.dependency.capacity : 0,
      successRate:
        callers === 0
          ? null
          : Math.round((counts.succeeded / callers) * 1000) / 10,
    };
  },
};
