import { combine, type FaultTypeSpec } from "../faults";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { serviceCall, serviceFaultTypes } from "./shared/service";

/**
 * The Poisoned Dispatch (#103, P4-03-12; pilot `poisoned-dispatch`, lesson
 * `poison-messages-and-shedding`, Signal Basin): observations arrive on an
 * ordered, partitioned queue; some are malformed and fail every time.
 *
 * A teaching model. Assumptions, for the model reviewer:
 * - Each partition is consumed in order by one worker: a message stays at
 *   the head of its partition until it is acknowledged, so a message that
 *   keeps failing blocks everything behind it (head-of-line blocking).
 * - A malformed message fails validation (10 ms) every time: a permanent
 *   failure. A valid one is written to the store; store errors and outages
 *   are transient failures.
 * - Policies:
 *   - "naive": retry the head message after 100 ms, forever;
 *   - "bounded": up to 1 + `retryBudget` attempts, then quarantine, without
 *     telling permanent from transient (so a store outage can quarantine
 *     valid messages);
 *   - "classify": validate first; a permanent failure is quarantined at
 *     once; a transient one gets 1 + `retryBudget` attempts, then is left
 *     unacknowledged and redelivered 1 s later (the lesson's `handle`).
 * - Acknowledge only after the outcome is durable: processed in the store,
 *   or written to quarantine with its reason. A failed quarantine write is
 *   retried; the message stays pending. Nothing is dropped: produced =
 *   processed + quarantined + pending, always.
 *
 * Event table:
 * | Event             | Priority | Effect |
 * |-------------------|----------|--------|
 * | `produce`         | dispatch | a new message joins its partition; the next message |
 * | `attemptDone`     | response | a processing attempt ends: acknowledge, or apply the policy |
 * | `quarantineDone`  | response | the quarantine write ends: acknowledge, or retry it |
 * | `resume`          | dispatch | a paused partition tries its head message again |
 *
 * Targets: `producer` (`malformed`: extra malformed messages), `store`
 * (outage, latency, errors) and `quarantine` (outage, errors).
 * Initial state: empty partitions, the first message at 0 ms.
 */

export const VALIDATE_MS = 10;
export const RETRY_DELAY_MS = 100;
export const REDELIVERY_MS = 1_000;
const QUARANTINE_MS = 20;

type EventType = "produce" | "attemptDone" | "quarantineDone" | "resume";
type Payload = {
  id?: number;
  partition?: number;
  ok?: boolean;
  permanent?: boolean;
};
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Message = {
  id: number;
  malformed: boolean;
  producedAt: number;
  /** Attempts in the current delivery (reset on redelivery). */
  attempts: number;
  /** Failed attempts across every delivery. */
  failures: number;
  toQuarantine: boolean;
};
type Partition = { queue: Message[]; busy: boolean; paused: boolean };

export type DispatchState = {
  controls: ControlValues;
  partitions: Partition[];
  produced: number;
  counts: {
    processed: number;
    quarantined: number;
    quarantinedValid: number;
    poisonAttempts: number;
    maxAttemptsOnPoison: number;
    transientFailures: number;
    redeliveries: number;
    quarantineWriteFailures: number;
  };
};

const EVENT_PRIORITY = {
  produce: PRIORITY.dispatch,
  attemptDone: PRIORITY.response,
  quarantineDone: PRIORITY.response,
  resume: PRIORITY.dispatch,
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

function pause(
  state: DispatchState,
  partition: number,
  delayMs: number,
  context: Context,
): void {
  state.partitions[partition].paused = true;
  schedule(context, "resume", context.now + delayMs, { partition });
}

/** Work on the partition's head message, if the worker is free. */
function tryStart(state: DispatchState, index: number, context: Context): void {
  const partition = state.partitions[index];
  const head = partition.queue[0];
  if (partition.busy || partition.paused || !head) return;
  partition.busy = true;

  if (head.toQuarantine) {
    const fate = serviceCall(
      context.faults("quarantine"),
      { baseLatencyMs: QUARANTINE_MS },
      (aspect) =>
        context.draw(
          `quarantine-${aspect}`,
          `${head.id}:${state.counts.quarantineWriteFailures}`,
        ),
    );
    schedule(context, "quarantineDone", context.now + fate.latencyMs, {
      partition: index,
      id: head.id,
      ok: fate.result === "ok",
    });
    return;
  }

  head.attempts++;
  if (head.malformed) {
    state.counts.poisonAttempts++;
    state.counts.maxAttemptsOnPoison = Math.max(
      state.counts.maxAttemptsOnPoison,
      head.attempts,
    );
    schedule(context, "attemptDone", context.now + VALIDATE_MS, {
      partition: index,
      id: head.id,
      ok: false,
      permanent: true,
    });
    return;
  }
  const fate = serviceCall(
    context.faults("store"),
    { baseLatencyMs: Number(state.controls.processMs) },
    (aspect) => context.draw(`store-${aspect}`, `${head.id}:${head.attempts}`),
  );
  schedule(context, "attemptDone", context.now + fate.latencyMs, {
    partition: index,
    id: head.id,
    ok: fate.result === "ok",
    permanent: false,
  });
}

function acknowledge(
  state: DispatchState,
  index: number,
  context: Context,
): void {
  const partition = state.partitions[index];
  partition.queue.shift();
  partition.busy = false;
  tryStart(state, index, context);
}

export const poisonedDispatchModel: SimulationModel<
  DispatchState,
  EventType,
  Payload
> = {
  id: "poisoned-dispatch",
  version: 1,

  controls: [
    {
      id: "policy",
      label: "When a message fails",
      kind: "choice",
      options: [
        { value: "naive", label: "Retry it until it works" },
        { value: "bounded", label: "Retry a few times, then quarantine it" },
        {
          value: "classify",
          label:
            "Quarantine bad messages at once; retry only transient failures",
        },
      ],
      default: "naive",
    },
    {
      id: "retryBudget",
      label: "Retries per message",
      kind: "range",
      min: 0,
      max: 5,
      step: 1,
      unit: "retries",
      default: 3,
    },
    {
      id: "partitions",
      label: "Partitions (one worker each)",
      kind: "range",
      min: 1,
      max: 8,
      step: 1,
      unit: "workers",
      default: 4,
    },
    {
      id: "malformedPercent",
      label: "Malformed messages",
      kind: "range",
      min: 0,
      max: 20,
      step: 1,
      unit: "%",
      default: 2,
    },
    {
      id: "messageRate",
      label: "Messages per second",
      kind: "range",
      min: 5,
      max: 100,
      step: 5,
      unit: "msg/s",
      default: 20,
    },
    {
      id: "processMs",
      label: "Processing time",
      kind: "range",
      min: 10,
      max: 500,
      step: 10,
      unit: "ms",
      default: 50,
    },
  ],

  metrics: [
    {
      id: "produced",
      label: "Produced",
      unit: "messages",
      description: "Messages put on the queue.",
    },
    {
      id: "processed",
      label: "Processed",
      unit: "messages",
      description: "Written to the store and acknowledged.",
    },
    {
      id: "quarantined",
      label: "Quarantined",
      unit: "messages",
      description: "Written to quarantine with a reason and acknowledged.",
    },
    {
      id: "quarantinedValid",
      label: "Valid messages quarantined",
      unit: "messages",
      description:
        "Good messages sent to quarantine because a transient failure looked permanent.",
    },
    {
      id: "pending",
      label: "Pending",
      unit: "messages",
      description: "Not yet acknowledged: queued or being worked on.",
    },
    {
      id: "validPending",
      label: "Valid messages pending",
      unit: "messages",
      description: "Good messages still waiting.",
    },
    {
      id: "oldestPendingAgeMs",
      label: "Oldest pending message",
      unit: "ms",
      description:
        "Age of the oldest unacknowledged message. No data when none.",
    },
    {
      id: "blockedPartitions",
      label: "Blocked partitions",
      unit: "partitions",
      description:
        "Partitions whose head message has already failed at least once.",
    },
    {
      id: "poisonAttempts",
      label: "Attempts on malformed messages",
      unit: "attempts",
      description: "Work spent on messages that can never succeed.",
    },
    {
      id: "maxAttemptsOnPoison",
      label: "Most attempts on one malformed message",
      unit: "attempts",
      description: "Bounded by 1 + retries unless the policy retries forever.",
    },
    {
      id: "transientFailures",
      label: "Transient failures",
      unit: "attempts",
      description: "Store errors and outages.",
    },
    {
      id: "redeliveries",
      label: "Redeliveries",
      unit: "messages",
      description:
        "Left unacknowledged after their retries, and delivered again.",
    },
  ],

  targets: [
    { id: "producer", label: "Producer" },
    { id: "store", label: "Store" },
    { id: "quarantine", label: "Quarantine table" },
  ],

  faultTypes: [
    {
      id: "malformed",
      label: "Malformed burst",
      description: "More of the messages produced are malformed.",
      targets: ["producer"],
      params: [
        {
          id: "percent",
          label: "Extra malformed",
          kind: "range",
          min: 5,
          max: 100,
          step: 5,
          unit: "%",
          default: 30,
        },
      ],
      overlap: {
        kind: "combine",
        rule: "Independent chances with the baseline: 1 − Π(1 − p).",
      },
      mutability: { scheduled: true, runtime: true },
    },
    ...serviceFaultTypes({
      latency: ["store"],
      errors: ["store", "quarantine"],
      outage: ["store", "quarantine"],
    }),
  ] satisfies FaultTypeSpec[],

  init(context, controls) {
    schedule(context, "produce", 0, { id: 0 });
    return {
      controls,
      partitions: Array.from({ length: 8 }, () => ({
        queue: [],
        busy: false,
        paused: false,
      })),
      produced: 0,
      counts: {
        processed: 0,
        quarantined: 0,
        quarantinedValid: 0,
        poisonAttempts: 0,
        maxAttemptsOnPoison: 0,
        transientFailures: 0,
        redeliveries: 0,
        quarantineWriteFailures: 0,
      },
    };
  },

  handle(state, event: Event, context) {
    const { id, partition: index } = event.payload;
    switch (event.type) {
      case "produce": {
        const chance =
          1 -
          (1 - Number(state.controls.malformedPercent) / 100) *
            (1 -
              combine.independentPercent(
                context
                  .faults("producer")
                  .filter((fault) => fault.type === "malformed"),
                "percent",
              ));
        const message: Message = {
          id: id!,
          malformed: context.draw("malformed", String(id)) < chance,
          producedAt: event.at,
          attempts: 0,
          failures: 0,
          toQuarantine: false,
        };
        const partition = id! % Number(state.controls.partitions);
        state.partitions[partition].queue.push(message);
        state.produced++;
        tryStart(state, partition, context);
        schedule(
          context,
          "produce",
          event.at +
            Math.max(1, Math.round(1_000 / Number(state.controls.messageRate))),
          { id: id! + 1 },
        );
        return;
      }

      case "attemptDone": {
        const partition = state.partitions[index!];
        partition.busy = false;
        const head = partition.queue[0];
        if (event.payload.ok) {
          state.counts.processed++;
          acknowledge(state, index!, context);
          return;
        }
        head.failures++;
        if (!event.payload.permanent) state.counts.transientFailures++;
        const budget = 1 + Number(state.controls.retryBudget);
        const policy = state.controls.policy;

        if (
          policy === "naive" ||
          (head.attempts < budget &&
            !(policy === "classify" && event.payload.permanent))
        ) {
          pause(state, index!, RETRY_DELAY_MS, context);
          return;
        }
        if (policy === "classify" && !event.payload.permanent) {
          // Transient and out of retries: leave it unacknowledged; it comes back.
          head.attempts = 0;
          state.counts.redeliveries++;
          pause(state, index!, REDELIVERY_MS, context);
          return;
        }
        head.toQuarantine = true;
        tryStart(state, index!, context);
        return;
      }

      case "quarantineDone": {
        const partition = state.partitions[index!];
        partition.busy = false;
        if (!event.payload.ok) {
          state.counts.quarantineWriteFailures++;
          pause(state, index!, RETRY_DELAY_MS, context); // not acknowledged: try the write again
          return;
        }
        state.counts.quarantined++;
        if (!partition.queue[0].malformed) state.counts.quarantinedValid++;
        acknowledge(state, index!, context);
        return;
      }

      case "resume": {
        state.partitions[index!].paused = false;
        tryStart(state, index!, context);
        return;
      }
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state, now) {
    let pending = 0;
    let validPending = 0;
    let oldest: number | null = null;
    let blocked = 0;
    for (const partition of state.partitions) {
      pending += partition.queue.length;
      for (const message of partition.queue) {
        if (!message.malformed) validPending++;
        oldest =
          oldest === null
            ? message.producedAt
            : Math.min(oldest, message.producedAt);
      }
      if ((partition.queue[0]?.failures ?? 0) > 0) blocked++;
    }
    return {
      produced: state.produced,
      processed: state.counts.processed,
      quarantined: state.counts.quarantined,
      quarantinedValid: state.counts.quarantinedValid,
      pending,
      validPending,
      oldestPendingAgeMs: oldest === null ? null : now - oldest,
      blockedPartitions: blocked,
      poisonAttempts: state.counts.poisonAttempts,
      maxAttemptsOnPoison: state.counts.maxAttemptsOnPoison,
      transientFailures: state.counts.transientFailures,
      redeliveries: state.counts.redeliveries,
    };
  },
};
