import type { TopologySpec } from "../topology";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import { PRIORITY, type ScheduledEvent } from "../scheduler";
import { serviceCall, serviceFaultTypes } from "./shared/service";

/**
 * The Phantom POST (#103, P4-03-08; pilot `phantom-post`, lesson
 * `duplicate-writes`): a field station POSTs observations; the database
 * commits; the response can be lost; the client times out and retries with
 * the same idempotency key.
 *
 * A teaching model. Assumptions, for the model reviewer:
 * - One idempotency key per logical operation, made before the first
 *   attempt and reused on every retry (the lesson's `submit`).
 * - Three protections:
 *   - "none": every attempt that reaches the database inserts a row;
 *   - "check-then-insert": the API reads for the key when the attempt
 *     arrives and inserts at commit time if it saw nothing, so two attempts
 *     in flight together both insert (the lesson's race);
 *   - "unique-key": insert-or-return-original happens atomically at commit
 *     (a unique constraint), so a duplicate attempt gets the original row.
 * - Atomic uniqueness and response loss are separate: a lost response
 *   never undoes a commit, and the model makes no exactly-once delivery
 *   claim. It only bounds committed rows per key.
 * - The client abandons an attempt at its timeout: a later response to an
 *   abandoned attempt is ignored. Definite errors (failed, rejected) are
 *   retried too, within the same budget.
 * - Operations start every 2 s on a fixed schedule; chances are keyed by
 *   operation and attempt, so baseline and faulted runs stay comparable.
 *
 * Event table:
 * | Event       | Priority | Effect |
 * |-------------|----------|--------|
 * | `operation` | dispatch | new key; first attempt; next operation in 2 s |
 * | `arrive`    | dispatch | the attempt reaches the API; check-then-insert reads; a rejected store answers at once |
 * | `commit`    | dispatch | the database commits (or fails) per the protection; the answer is sent unless lost |
 * | `response`  | response | the client accepts the answer for its current attempt |
 * | `timeout`   | timeout  | the current attempt is abandoned; retry within budget, or give up |
 *
 * Targets: `request-path`, `store`, `response-path`.
 * Initial state: no rows, no operations; the first operation at 0 ms.
 */

export const OPERATION_EVERY_MS = 2_000;
const NETWORK_MS = 30;

type EventType = "operation" | "arrive" | "commit" | "response" | "timeout";
type Result = "ok" | "failed" | "rejected";
type Payload = {
  op: number;
  attempt?: number;
  sawExisting?: boolean;
  failed?: boolean;
  result?: Result;
  rowId?: number;
  replayed?: boolean;
};
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Operation = {
  attempts: number;
  timeoutId: string | null;
  /** "pending" until answered or given up on. */
  outcome: "pending" | "succeeded" | "failed" | "rejected" | "gave-up";
  /** The row id the client was told about, if any. */
  answeredRow: number | null;
};

export type PhantomState = {
  controls: ControlValues;
  operations: Operation[];
  /** Committed rows by key (operation), in commit order: row ids. */
  rows: Map<number, number[]>;
  nextRowId: number;
  counts: {
    retries: number;
    lostResponses: number;
    replayed: number;
    mismatchedReplays: number;
    lateResponses: number;
    attemptsSucceeded: number;
    attemptsFailed: number;
    attemptsRejected: number;
    attemptsTimedOut: number;
  };
};

const EVENT_PRIORITY = {
  operation: PRIORITY.dispatch,
  arrive: PRIORITY.dispatch,
  commit: PRIORITY.dispatch,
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

function key(op: number, attempt: number): string {
  return `${op}:${attempt}`;
}

function networkMs(
  context: Context,
  path: "request-path" | "response-path",
  op: number,
  attempt: number,
): number {
  return serviceCall(
    context.faults(path),
    { baseLatencyMs: NETWORK_MS },
    (aspect) => context.draw(`${path}-${aspect}`, key(op, attempt)),
  ).latencyMs;
}

function send(state: PhantomState, op: number, context: Context): void {
  const operation = state.operations[op];
  operation.attempts++;
  const attempt = operation.attempts;
  if (attempt > 1) state.counts.retries++;
  schedule(
    context,
    "arrive",
    context.now + networkMs(context, "request-path", op, attempt),
    { op, attempt },
  );
  operation.timeoutId = schedule(
    context,
    "timeout",
    context.now + Number(state.controls.clientTimeoutMs),
    {
      op,
      attempt,
    },
  );
}

/** The API answers; the answer may be lost on the response path. */
function respond(
  state: PhantomState,
  payload: Payload,
  context: Context,
): void {
  const { op, attempt } = payload;
  const lost = serviceCall(
    context.faults("response-path"),
    {
      baseLatencyMs: NETWORK_MS,
      lossPercent: Number(state.controls.responseLoss),
    },
    (aspect) => context.draw(`response-path-${aspect}`, key(op, attempt!)),
  );
  if (lost.responseLost) {
    state.counts.lostResponses++;
    return;
  }
  schedule(context, "response", context.now + lost.latencyMs, payload);
}

function insert(state: PhantomState, op: number): number {
  const rowId = state.nextRowId++;
  state.rows.set(op, [...(state.rows.get(op) ?? []), rowId]);
  return rowId;
}

function finish(
  state: PhantomState,
  op: number,
  outcome: Operation["outcome"],
  row: number | null,
): void {
  const operation = state.operations[op];
  operation.outcome = outcome;
  operation.answeredRow = row;
  operation.timeoutId = null;
}

/** What the lab workspace draws (#87). Presentation only: runs never read it. */
const PHANTOM_POST_TOPOLOGY: TopologySpec = {
  description: "A field station POSTs each observation to the API with an idempotency key. The API commits it to the database and replies. If the reply is lost or slow, the station times out and retries with the same key.",
  width: 760,
  height: 200,
  nodes: [
    { id: "station", label: "Field station", kind: "client", x: 90, y: 100, metrics: ["operations", "succeeded", "gaveUp", "retries"] },
    { id: "api", label: "API", kind: "service", x: 380, y: 100, metrics: ["inFlight", "replayed", "mismatchedReplays"] },
    { id: "store", label: "Database", kind: "database", x: 660, y: 100, target: "store", metrics: ["committedRows", "duplicateRows", "unconfirmedCommits"] },
  ],
  edges: [
    { from: "station", to: "api", label: "POST + key", kind: "normal", target: "request-path", via: [[90, 30], [380, 30]] },
    { from: "api", to: "station", label: "response", kind: "normal", target: "response-path", via: [[380, 170], [90, 170]] },
    { from: "api", to: "store", label: "commit", kind: "normal" },
  ],
};

export const phantomPostModel: SimulationModel<
  PhantomState,
  EventType,
  Payload
> = {
  id: "phantom-post",
  version: 1,

  controls: [
    {
      id: "protection",
      label: "Duplicate protection",
      kind: "choice",
      options: [
        { value: "none", label: "None: every attempt inserts a row" },
        { value: "check-then-insert", label: "Check for the key, then insert" },
        { value: "unique-key", label: "Unique constraint on the key (atomic)" },
      ],
      default: "none",
    },
    {
      id: "retryBudget",
      label: "Retries per operation",
      kind: "range",
      min: 0,
      max: 3,
      step: 1,
      unit: "retries",
      default: 2,
    },
    {
      id: "clientTimeoutMs",
      label: "Client timeout",
      kind: "range",
      min: 200,
      max: 3_000,
      step: 100,
      unit: "ms",
      default: 800,
    },
    {
      id: "storeLatencyMs",
      label: "Normal commit time",
      kind: "range",
      min: 20,
      max: 1_000,
      step: 10,
      unit: "ms",
      default: 120,
    },
    {
      id: "responseLoss",
      label: "Responses lost on the way back",
      kind: "range",
      min: 0,
      max: 50,
      step: 5,
      unit: "%",
      default: 20,
    },
  ],

  metrics: [
    {
      id: "operations",
      label: "Operations",
      unit: "operations",
      description: "Logical POSTs started, one idempotency key each.",
    },
    {
      id: "committedRows",
      label: "Rows committed",
      unit: "rows",
      description: "Rows in the database.",
    },
    {
      id: "duplicateRows",
      label: "Duplicate rows",
      unit: "rows",
      description:
        "Rows beyond one per operation. Zero means at most one committed record per logical operation.",
    },
    {
      id: "succeeded",
      label: "Operations answered",
      unit: "operations",
      description: "The client got a success answer.",
      outcome: "succeeded",
    },
    {
      id: "gaveUp",
      label: "Gave up, outcome unknown",
      unit: "operations",
      description:
        "Retries ran out with no answer. The row may or may not exist.",
    },
    {
      id: "unconfirmedCommits",
      label: "Committed but never confirmed",
      unit: "operations",
      description:
        "The client gave up, yet a row exists: a timeout did not mean nothing happened.",
    },
    {
      id: "failed",
      label: "Operations failed",
      unit: "operations",
      description: "Ended with a definite error after the last retry.",
      outcome: "failed",
    },
    {
      id: "retries",
      label: "Retries",
      unit: "attempts",
      description: "Attempts after the first, all with the same key.",
    },
    {
      id: "lostResponses",
      label: "Lost responses",
      unit: "responses",
      description: "Answers sent but never delivered.",
    },
    {
      id: "replayed",
      label: "Original outcome returned",
      unit: "responses",
      description: "Duplicate attempts answered with the original row.",
    },
    {
      id: "mismatchedReplays",
      label: "Answers naming a different row",
      unit: "answers",
      description:
        "The client was told about a row other than its operation's first. Zero when protection works.",
    },
    {
      id: "inFlight",
      label: "Attempts in flight",
      unit: "attempts",
      description: "Attempts the client is still waiting on.",
      outcome: "in-flight",
    },
    {
      id: "attemptsTimedOut",
      label: "Attempts timed out",
      unit: "attempts",
      description: "Attempts the client abandoned at its timeout.",
      outcome: "timed-out",
    },
  ],

  targets: [
    { id: "request-path", label: "Network: station to API" },
    { id: "store", label: "Database" },
    { id: "response-path", label: "Network: API to station" },
  ],

  faultTypes: serviceFaultTypes({
    latency: ["request-path", "store", "response-path"],
    errors: ["store"],
    responseLoss: ["response-path"],
    outage: ["store"],
  }),

  topology: PHANTOM_POST_TOPOLOGY,
  init(context, controls) {
    schedule(context, "operation", 0, { op: 0 });
    return {
      controls,
      operations: [],
      rows: new Map(),
      nextRowId: 1,
      counts: {
        retries: 0,
        lostResponses: 0,
        replayed: 0,
        mismatchedReplays: 0,
        lateResponses: 0,
        attemptsSucceeded: 0,
        attemptsFailed: 0,
        attemptsRejected: 0,
        attemptsTimedOut: 0,
      },
    };
  },

  handle(state, event: Event, context) {
    const { op, attempt } = event.payload;
    switch (event.type) {
      case "operation": {
        state.operations[op] = {
          attempts: 0,
          timeoutId: null,
          outcome: "pending",
          answeredRow: null,
        };
        send(state, op, context);
        schedule(context, "operation", event.at + OPERATION_EVERY_MS, {
          op: op + 1,
        });
        return;
      }

      case "arrive": {
        const fate = serviceCall(
          context.faults("store"),
          { baseLatencyMs: Number(state.controls.storeLatencyMs) },
          (aspect) => context.draw(`store-${aspect}`, key(op, attempt!)),
        );
        if (fate.result === "rejected") {
          respond(state, { op, attempt, result: "rejected" }, context);
          return;
        }
        const sawExisting =
          state.controls.protection === "check-then-insert" &&
          (state.rows.get(op)?.length ?? 0) > 0;
        schedule(context, "commit", context.now + fate.latencyMs, {
          op,
          attempt,
          sawExisting,
          failed: fate.result === "failed",
        });
        return;
      }

      case "commit": {
        if (event.payload.failed) {
          respond(state, { op, attempt, result: "failed" }, context); // rolled back: nothing written
          return;
        }
        const existing = state.rows.get(op) ?? [];
        const protection = state.controls.protection;
        const replay =
          (protection === "unique-key" && existing.length > 0) ||
          (protection === "check-then-insert" &&
            event.payload.sawExisting === true);
        const rowId = replay ? existing[0] : insert(state, op);
        respond(
          state,
          { op, attempt, result: "ok", rowId, replayed: replay },
          context,
        );
        return;
      }

      case "response": {
        const operation = state.operations[op];
        if (operation.outcome !== "pending" || attempt !== operation.attempts) {
          state.counts.lateResponses++; // an abandoned attempt: the client stopped listening
          return;
        }
        if (operation.timeoutId) context.cancel(operation.timeoutId);
        const { result, rowId, replayed } = event.payload;
        if (result === "ok") {
          state.counts.attemptsSucceeded++;
          if (replayed) state.counts.replayed++;
          if (rowId !== state.rows.get(op)![0])
            state.counts.mismatchedReplays++;
          finish(state, op, "succeeded", rowId!);
          return;
        }
        state.counts[
          result === "failed" ? "attemptsFailed" : "attemptsRejected"
        ]++;
        operation.timeoutId = null;
        if (operation.attempts <= Number(state.controls.retryBudget))
          send(state, op, context);
        else finish(state, op, result!, null);
        return;
      }

      case "timeout": {
        const operation = state.operations[op];
        if (operation.outcome !== "pending" || attempt !== operation.attempts)
          return;
        state.counts.attemptsTimedOut++;
        if (operation.attempts <= Number(state.controls.retryBudget))
          send(state, op, context);
        else finish(state, op, "gave-up", null);
        return;
      }
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state) {
    let committedRows = 0;
    let duplicateRows = 0;
    for (const rows of state.rows.values()) {
      committedRows += rows.length;
      duplicateRows += rows.length - 1;
    }
    let succeeded = 0;
    let gaveUp = 0;
    let failed = 0;
    let unconfirmedCommits = 0;
    let inFlight = 0;
    state.operations.forEach((operation, op) => {
      if (operation.outcome === "pending") inFlight++;
      else if (operation.outcome === "succeeded") succeeded++;
      else if (operation.outcome === "gave-up") {
        gaveUp++;
        if ((state.rows.get(op)?.length ?? 0) > 0) unconfirmedCommits++;
      } else failed++;
    });
    return {
      operations: state.operations.length,
      committedRows,
      duplicateRows,
      succeeded,
      gaveUp,
      unconfirmedCommits,
      failed,
      retries: state.counts.retries,
      lostResponses: state.counts.lostResponses,
      replayed: state.counts.replayed,
      mismatchedReplays: state.counts.mismatchedReplays,
      inFlight,
      attemptsTimedOut: state.counts.attemptsTimedOut,
    };
  },
};
