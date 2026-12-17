import type { ActiveFault, FaultTypeSpec } from "../faults";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";

/**
 * The Posse Stays Together (#103, P4-03-09; pilot `posse-stays-together`,
 * lesson `taskgroup`): a parent starts four riders; one fails partway.
 *
 * A teaching model of asyncio's cancellation rules, not Python execution.
 * Assumptions, for the model reviewer:
 * - Each rider works in steps; between steps is an `await`, its only
 *   cancellation point. Cancellation is a request delivered at the next
 *   step boundary, never mid-step.
 * - "independent" (asyncio.create_task + gather without options): the
 *   first failure reaches the parent at once; the scope is left while the
 *   other riders keep running, unwatched (orphans).
 * - "structured" (TaskGroup): the first failure requests cancellation of
 *   every unfinished rider, the scope waits for each to finish, cleanup
 *   included, then raises one ExceptionGroup with every failure. Cancelled
 *   riders are not failures. Nothing is rolled back.
 * - A cancelled rider runs its `finally` cleanup for `cleanupMs`, then ends
 *   cancelled. A rider that swallows CancelledError ignores the request
 *   and works to its natural end; the group still waits for it.
 * - A failure during cleanup isn't modelled: cleanup always finishes.
 *
 * Event table:
 * | Event         | Priority | Effect |
 * |---------------|----------|--------|
 * | `start`       | dispatch | the four riders start; rider-1's failure is scheduled at `failAtMs` |
 * | `step`        | dispatch | a step ends at an `await`: deliver a pending cancellation, finish, or step again |
 * | `fail`        | fault    | a rider raises: the scope reacts per policy |
 * | `cleanupDone` | dispatch | a cancelled rider's `finally` has finished |
 *
 * Targets `rider-1` … `rider-4`: `raise` (the rider fails at once) and
 * `stall` (its steps take longer: a stretch with no `await`).
 * Initial state: nothing running; the riders start at 0 ms.
 */

export const RIDERS = ["rider-1", "rider-2", "rider-3", "rider-4"] as const;

type RiderStatus =
  "running" | "cleaning-up" | "completed" | "failed" | "cancelled";
type EventType = "start" | "step" | "fail" | "cleanupDone";
type Payload = { rider?: number };
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Rider = {
  status: RiderStatus;
  workDoneMs: number;
  cancelRequested: boolean;
  stepId: string | null;
  stepStartedMs: number;
};

export type PosseState = {
  controls: ControlValues;
  riders: Rider[];
  scope: {
    status: "running" | "exited";
    exitedAtMs: number | null;
    failures: number;
    raised: "none" | "exception" | "exception-group";
  };
  counts: {
    cleanupsStarted: number;
    cleanupsFinished: number;
    orphanWorkMs: number;
    activeAtExit: number | null;
    ignoredCancels: number;
  };
};

const EVENT_PRIORITY = {
  start: PRIORITY.dispatch,
  step: PRIORITY.dispatch,
  fail: PRIORITY.fault,
  // The rider's own continuation, like a step: a zero-length cleanup lands
  // at the same instant, after the step that started it.
  cleanupDone: PRIORITY.dispatch,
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

function active(rider: Rider): boolean {
  return rider.status === "running" || rider.status === "cleaning-up";
}

function stepLength(
  state: PosseState,
  rider: number,
  context: Context,
): number {
  const stall = context
    .faults(RIDERS[rider])
    .filter((fault) => fault.type === "stall")
    .reduce((total, fault) => total + Number(fault.params.extraMs), 0);
  return Number(state.controls.stepMs) + stall;
}

function nextStep(state: PosseState, rider: number, context: Context): void {
  state.riders[rider].stepStartedMs = context.now;
  state.riders[rider].stepId = schedule(
    context,
    "step",
    context.now + stepLength(state, rider, context),
    { rider },
  );
}

function exitScope(state: PosseState, context: Context): void {
  const { scope } = state;
  scope.status = "exited";
  scope.exitedAtMs = context.now;
  scope.raised =
    scope.failures === 0
      ? "none"
      : state.controls.scope === "structured"
        ? "exception-group"
        : "exception";
  state.counts.activeAtExit = state.riders.filter(active).length;
}

/** In a structured scope, exit once every rider has finished. */
function maybeExit(state: PosseState, context: Context): void {
  if (state.scope.status === "exited") return;
  if (state.riders.every((rider) => !active(rider))) exitScope(state, context);
}

function riderFails(state: PosseState, index: number, context: Context): void {
  const rider = state.riders[index];
  if (rider.status !== "running") return;
  rider.status = "failed";
  if (rider.stepId) context.cancel(rider.stepId);
  rider.stepId = null;
  state.scope.failures++;
  if (state.scope.status === "exited") return; // nobody is watching any more

  if (state.controls.scope === "independent") {
    exitScope(state, context); // the parent sees the first failure and leaves
    return;
  }
  for (const other of state.riders)
    if (other.status === "running") other.cancelRequested = true;
  maybeExit(state, context);
}

export const posseStaysTogetherModel: SimulationModel<
  PosseState,
  EventType,
  Payload
> = {
  id: "posse-stays-together",
  version: 1,

  controls: [
    {
      id: "scope",
      label: "How the riders are started",
      kind: "choice",
      options: [
        {
          value: "independent",
          label: "Independent tasks (create_task + gather)",
        },
        { value: "structured", label: "A structured scope (TaskGroup)" },
      ],
      default: "independent",
    },
    {
      id: "taskMs",
      label: "Work each rider has to do",
      kind: "range",
      min: 1_000,
      max: 10_000,
      step: 500,
      unit: "ms",
      default: 6_000,
    },
    {
      id: "stepMs",
      label: "Time between awaits",
      kind: "range",
      min: 100,
      max: 2_000,
      step: 100,
      unit: "ms",
      default: 500,
    },
    {
      id: "failAtMs",
      label: "Rider 1 fails at",
      kind: "range",
      min: 500,
      max: 9_500,
      step: 500,
      unit: "ms",
      default: 1_500,
    },
    {
      id: "cleanupMs",
      label: "Cleanup in finally",
      kind: "range",
      min: 0,
      max: 2_000,
      step: 100,
      unit: "ms",
      default: 300,
    },
    {
      id: "swallowCancel",
      label: "Rider 4 catches CancelledError",
      kind: "choice",
      options: [
        { value: "no", label: "No: it cleans up and lets it propagate" },
        { value: "yes", label: "Yes: it carries on working" },
      ],
      default: "no",
    },
  ],

  metrics: [
    {
      id: "activeRiders",
      label: "Riders still active",
      unit: "riders",
      description: "Running or cleaning up.",
    },
    {
      id: "scopeExited",
      label: "Scope exited",
      unit: "",
      description: "1 once the parent has left the scope.",
    },
    {
      id: "scopeExitedAtMs",
      label: "Scope exited at",
      unit: "ms",
      description: "When the parent left. No data until it does.",
    },
    {
      id: "activeAtExit",
      label: "Still active when the scope exited",
      unit: "riders",
      description:
        "Riders running or cleaning up at the moment the parent left. Zero for a structured scope.",
    },
    {
      id: "orphanWorkMs",
      label: "Work after the scope exited",
      unit: "ms",
      description: "Rider time spent after nobody was waiting for it.",
    },
    {
      id: "completed",
      label: "Riders completed",
      unit: "riders",
      description: "Finished their work.",
    },
    {
      id: "failed",
      label: "Riders failed",
      unit: "riders",
      description: "Raised an exception.",
    },
    {
      id: "cancelled",
      label: "Riders cancelled",
      unit: "riders",
      description: "Took the cancellation at an await and finished cleanup.",
    },
    {
      id: "cleanupsStarted",
      label: "Cleanups started",
      unit: "",
      description: "finally blocks entered after a cancellation.",
    },
    {
      id: "cleanupsFinished",
      label: "Cleanups finished",
      unit: "",
      description: "finally blocks that ran to the end.",
    },
    {
      id: "ignoredCancels",
      label: "Cancellations ignored",
      unit: "",
      description: "Requests a rider caught and carried on past.",
    },
  ],

  targets: RIDERS.map((id, index) => ({ id, label: `Rider ${index + 1}` })),

  faultTypes: [
    {
      id: "raise",
      label: "Rider raises",
      description: "The rider fails at once with an exception.",
      targets: [...RIDERS],
      params: [],
      overlap: {
        kind: "combine",
        rule: "The first raise ends the rider; later ones change nothing.",
      },
      mutability: { scheduled: true, runtime: true },
    },
    {
      id: "stall",
      label: "Long stretch without an await",
      description:
        "The rider's steps take longer, so a cancellation waits longer to land.",
      targets: [...RIDERS],
      params: [
        {
          id: "extraMs",
          label: "Extra time per step",
          kind: "range",
          min: 100,
          max: 5_000,
          step: 100,
          unit: "ms",
          default: 1_000,
        },
      ],
      overlap: { kind: "combine", rule: "Overlapping stalls add up." },
      mutability: { scheduled: true, runtime: true },
    },
  ] satisfies FaultTypeSpec[],

  init(context, controls) {
    schedule(context, "start", 0, {});
    return {
      controls,
      riders: RIDERS.map(() => ({
        status: "running",
        workDoneMs: 0,
        cancelRequested: false,
        stepId: null,
        stepStartedMs: 0,
      })),
      scope: {
        status: "running",
        exitedAtMs: null,
        failures: 0,
        raised: "none",
      },
      counts: {
        cleanupsStarted: 0,
        cleanupsFinished: 0,
        orphanWorkMs: 0,
        activeAtExit: null,
        ignoredCancels: 0,
      },
    };
  },

  handle(state, event: Event, context) {
    switch (event.type) {
      case "start": {
        state.riders.forEach((_, index) => nextStep(state, index, context));
        schedule(context, "fail", Number(state.controls.failAtMs), {
          rider: 0,
        });
        return;
      }

      case "step": {
        const index = event.payload.rider!;
        const rider = state.riders[index];
        if (rider.status !== "running") return;
        rider.stepId = null;
        // Each step is `stepMs` of progress, however long a stall made it take.
        rider.workDoneMs += Number(state.controls.stepMs);
        if (state.scope.status === "exited") {
          state.counts.orphanWorkMs +=
            event.at - Math.max(rider.stepStartedMs, state.scope.exitedAtMs!);
        }

        if (rider.cancelRequested) {
          if (index === 3 && state.controls.swallowCancel === "yes") {
            state.counts.ignoredCancels++;
            rider.cancelRequested = false; // caught and carried on
          } else {
            rider.status = "cleaning-up";
            state.counts.cleanupsStarted++;
            schedule(
              context,
              "cleanupDone",
              event.at + Number(state.controls.cleanupMs),
              { rider: index },
            );
            return;
          }
        }
        if (rider.workDoneMs >= Number(state.controls.taskMs)) {
          rider.status = "completed";
          maybeExit(state, context);
          return;
        }
        nextStep(state, index, context);
        return;
      }

      case "fail": {
        riderFails(state, event.payload.rider!, context);
        return;
      }

      case "cleanupDone": {
        const rider = state.riders[event.payload.rider!];
        rider.status = "cancelled";
        state.counts.cleanupsFinished++;
        maybeExit(state, context);
        return;
      }
    }
  },

  onFault(state, fault: ActiveFault, phase, context) {
    if (fault.type === "raise" && phase === "active")
      riderFails(state, RIDERS.indexOf(fault.target as never), context);
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state) {
    const count = (status: RiderStatus) =>
      state.riders.filter((rider) => rider.status === status).length;
    return {
      activeRiders: state.riders.filter(active).length,
      scopeExited: state.scope.status === "exited" ? 1 : 0,
      scopeExitedAtMs: state.scope.exitedAtMs,
      activeAtExit: state.counts.activeAtExit,
      orphanWorkMs: state.counts.orphanWorkMs,
      completed: count("completed"),
      failed: count("failed"),
      cancelled: count("cancelled"),
      cleanupsStarted: state.counts.cleanupsStarted,
      cleanupsFinished: state.counts.cleanupsFinished,
      ignoredCancels: state.counts.ignoredCancels,
    };
  },
};
