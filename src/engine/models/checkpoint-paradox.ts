import type { TopologySpec } from "../topology";
import { exponentialMs } from "../random";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import type { ScheduledEvent } from "../scheduler";

/**
 * The Checkpoint Paradox (#44): a consumer reads a log of events, applies
 * each event's effect to a database, and records a checkpoint (the next
 * offset to read after a restart). Crashes wipe everything in memory; the
 * consumer restarts RESTART_MS later from the last durable checkpoint.
 *
 * What survives a crash: applied effects, the applied-events table (when
 * enabled; it commits with the effect), and the checkpoint. What does not:
 * in-flight work, and finished work whose checkpoint was not yet written.
 */

export const RESTART_MS = 2_000;
export const PROCESS_FLOOR_MS = 20;
export const PROCESS_TAIL_MEAN_MS = 30;
/** A separate checkpoint write after the effect is not instant. */
export const CHECKPOINT_WRITE_MS = 30;

type EventType = "produce" | "crash" | "restart" | "processed" | "checkpoint";
type Payload = { generation: number; offset?: number; commitTo?: number } | null;
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type State = {
  controls: ControlValues;
  produced: number;
  /** Durable. */
  committed: number;
  applied: number[];
  appliedTable: Set<number>;
  /** In memory: lost on a crash. */
  generation: number;
  up: boolean;
  nextFetch: number;
  busy: number;
  inFlight: Set<number>;
  finished: Set<number>;
  sinceCheckpoint: number;
  /** "before" mode: events read and checkpointed, not yet processed. */
  buffer: number[];
  highestFetched: number;
  counts: { crashes: number; replayed: number; skipped: number };
};

const PRIORITY = { crash: 0, processed: 10, checkpoint: 15, produce: 20, restart: 25 } as const;

function num(controls: ControlValues, id: string): number {
  return Number(controls[id]);
}

function schedule(context: Context, type: EventType, at: number, payload: Payload): void {
  context.schedule({ at, priority: PRIORITY[type], type, payload });
}

/** The offset a checkpoint may move to, given what has finished. */
function commitCandidate(state: State): number {
  if (state.controls.commitRule === "highest") {
    let highest = -1;
    for (const offset of state.finished) highest = Math.max(highest, offset);
    return Math.max(state.committed, highest + 1);
  }
  let next = state.committed;
  while (state.finished.has(next)) next++;
  return next;
}

function moveCheckpoint(state: State, to: number): void {
  if (to <= state.committed) return;
  for (const offset of [...state.finished]) {
    if (offset < to) state.finished.delete(offset);
  }
  state.committed = to;
}

function nextOffset(state: State): number | undefined {
  if (state.controls.mode !== "before") {
    return state.nextFetch < state.produced ? state.nextFetch++ : undefined;
  }
  // Read a batch, checkpoint it straight away (like auto-commit on poll),
  // then work through the buffer.
  if (state.buffer.length === 0 && state.nextFetch < state.produced) {
    const end = Math.min(state.produced, state.nextFetch + num(state.controls, "checkpointEvery"));
    for (let offset = state.nextFetch; offset < end; offset++) state.buffer.push(offset);
    state.nextFetch = end;
    moveCheckpoint(state, end);
  }
  return state.buffer.shift();
}

function dispatch(state: State, context: Context): void {
  if (!state.up) return;
  const workers = num(state.controls, "workers");

  while (state.busy < workers) {
    const offset = nextOffset(state);
    if (offset === undefined) return;
    if (offset <= state.highestFetched) state.counts.replayed++;
    state.highestFetched = Math.max(state.highestFetched, offset);
    state.busy++;
    state.inFlight.add(offset);

    const duration =
      PROCESS_FLOOR_MS + exponentialMs(context.random("processing"), PROCESS_TAIL_MEAN_MS);
    schedule(context, "processed", context.now + duration, { generation: state.generation, offset });
  }
}

function scheduleCrash(state: State, context: Context): void {
  const perMinute = num(state.controls, "crashesPerMinute");
  if (perMinute <= 0) return;
  const gap = exponentialMs(context.random("crashes"), 60_000 / perMinute);
  schedule(context, "crash", context.now + gap, null);
}

/** What the lab workspace draws (#87). Presentation only: runs never read it. */
const CHECKPOINT_PARADOX_TOPOLOGY: TopologySpec = {
  description: "A consumer reads events from a log, applies each event's effect to a database, and records a checkpoint. After a crash it restarts from the last durable checkpoint.",
  width: 720,
  height: 240,
  nodes: [
    { id: "log", label: "Event log", kind: "queue", x: 100, y: 70, metrics: ["lag"] },
    { id: "consumer", label: "Consumer", kind: "worker", x: 360, y: 70, metrics: ["crashes", "replayed", "skipped"] },
    { id: "database", label: "Database", kind: "database", x: 620, y: 70, metrics: ["duplicates", "lost"] },
    { id: "checkpoint", label: "Checkpoint", kind: "state", x: 360, y: 190, metrics: ["committed"] },
  ],
  edges: [
    { from: "log", to: "consumer", label: "read next", kind: "normal" },
    { from: "consumer", to: "database", label: "apply effect", kind: "normal" },
    { from: "consumer", to: "checkpoint", label: "record offset", kind: "normal" },
    { from: "checkpoint", to: "log", label: "restart from", kind: "retry", via: [[100, 190]] },
  ],
};

export const checkpointParadoxModel: SimulationModel<State, EventType, Payload> = {
  id: "checkpoint-paradox",
  version: 1,

  controls: [
    { id: "eventsPerSecond", label: "Incoming events", kind: "range", min: 5, max: 60, step: 5, unit: "events/s", default: 30 },
    { id: "workers", label: "Workers", kind: "range", min: 1, max: 4, step: 1, unit: "workers", default: 1 },
    {
      id: "mode",
      label: "When the checkpoint moves",
      kind: "choice",
      options: [
        { value: "before", label: "When the event is read (before the effect)" },
        { value: "after", label: "After the effect, as a separate write" },
        { value: "atomic", label: "In the same transaction as the effect" },
      ],
      default: "after",
    },
    { id: "checkpointEvery", label: "Events per checkpoint write", kind: "range", min: 1, max: 50, step: 1, unit: "events", default: 10 },
    {
      id: "commitRule",
      label: "With several workers, commit up to",
      kind: "choice",
      options: [
        { value: "highest", label: "The highest finished offset" },
        { value: "contiguous", label: "The end of the contiguous finished range" },
      ],
      default: "highest",
    },
    {
      id: "dedup",
      label: "Applied-events table",
      kind: "choice",
      options: [
        { value: "no", label: "No: replayed events apply again" },
        { value: "yes", label: "Yes: record each event ID with its effect and skip repeats" },
      ],
      default: "no",
    },
    { id: "crashesPerMinute", label: "Consumer crashes", kind: "range", min: 0, max: 6, step: 1, unit: "per minute", default: 3 },
  ],

  metrics: [
    { id: "committed", label: "Checkpoint", unit: "", description: "The offset a restarted consumer resumes from." },
    { id: "lag", label: "Lag", unit: "events", description: "Events produced but not yet behind the checkpoint." },
    { id: "lost", label: "Lost events", unit: "events", description: "Events behind the checkpoint whose effect never happened." },
    { id: "duplicates", label: "Duplicate effects", unit: "effects", description: "Effects applied more than once." },
    { id: "replayed", label: "Replayed reads", unit: "events", description: "Events read again after a restart." },
    { id: "skipped", label: "Repeats skipped", unit: "events", description: "Replayed events the applied-events table recognised." },
    { id: "crashes", label: "Crashes", unit: "", description: "Consumer crashes so far." },
  ],

  topology: CHECKPOINT_PARADOX_TOPOLOGY,
  init(context, controls) {
    const state: State = {
      controls,
      produced: 0,
      committed: 0,
      applied: [],
      appliedTable: new Set(),
      generation: 0,
      up: true,
      nextFetch: 0,
      busy: 0,
      inFlight: new Set(),
      finished: new Set(),
      sinceCheckpoint: 0,
      buffer: [],
      highestFetched: -1,
      counts: { crashes: 0, replayed: 0, skipped: 0 },
    };
    const gap = exponentialMs(context.random("produce"), 1_000 / num(controls, "eventsPerSecond"));
    schedule(context, "produce", gap, null);
    scheduleCrash(state, context);
    return state;
  },

  handle(state, event: Event, context) {
    const now = event.at;

    switch (event.type) {
      case "produce": {
        state.produced++;
        state.applied.push(0);
        const gap = exponentialMs(context.random("produce"), 1_000 / num(state.controls, "eventsPerSecond"));
        schedule(context, "produce", now + gap, null);
        dispatch(state, context);
        return;
      }

      case "crash": {
        scheduleCrash(state, context);
        if (!state.up) return;
        state.counts.crashes++;
        state.up = false;
        state.generation++; // in-flight work and pending writes are gone
        state.busy = 0;
        state.inFlight.clear();
        state.finished.clear();
        state.buffer = [];
        state.sinceCheckpoint = 0;
        schedule(context, "restart", now + RESTART_MS, null);
        return;
      }

      case "restart": {
        state.up = true;
        state.nextFetch = state.committed;
        dispatch(state, context);
        return;
      }

      case "processed": {
        if (event.payload!.generation !== state.generation) return; // crashed meanwhile
        const offset = event.payload!.offset!;
        state.busy--;
        state.inFlight.delete(offset);

        // The effect (and, if enabled, its applied-events row) commit together.
        if (state.controls.dedup === "yes" && state.appliedTable.has(offset)) {
          state.counts.skipped++;
        } else {
          state.applied[offset]++;
          if (state.controls.dedup === "yes") state.appliedTable.add(offset);
        }
        state.finished.add(offset);

        if (state.controls.mode === "atomic") {
          // The checkpoint is part of the same transaction: no gap to crash in.
          moveCheckpoint(state, commitCandidate(state));
        } else if (state.controls.mode === "after") {
          state.sinceCheckpoint++;
          if (state.sinceCheckpoint >= num(state.controls, "checkpointEvery")) {
            state.sinceCheckpoint = 0;
            schedule(context, "checkpoint", now + CHECKPOINT_WRITE_MS, {
              generation: state.generation,
              commitTo: commitCandidate(state),
            });
          }
        }
        dispatch(state, context);
        return;
      }

      case "checkpoint": {
        if (event.payload!.generation !== state.generation) return; // crashed before the write
        moveCheckpoint(state, event.payload!.commitTo!);
        return;
      }
    }
  },

  applyControls(state, controls, context) {
    state.controls = controls;
    dispatch(state, context);
  },

  measure(state) {
    let lost = 0;
    let duplicates = 0;
    for (let offset = 0; offset < state.applied.length; offset++) {
      const count = state.applied[offset];
      if (count > 1) duplicates += count - 1;
      const pending = state.inFlight.has(offset) || state.buffer.includes(offset);
      if (count === 0 && offset < state.committed && !pending) lost++;
    }
    return {
      committed: state.committed,
      lag: state.produced - state.committed,
      lost,
      duplicates,
      replayed: state.counts.replayed,
      skipped: state.counts.skipped,
      crashes: state.counts.crashes,
    };
  },
};
