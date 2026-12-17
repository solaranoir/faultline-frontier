import type { TopologySpec } from "../topology";
import { exponentialMs } from "../random";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import type { ScheduledEvent } from "../scheduler";

/**
 * The Lease Expiration Lab (#43): two workers compete for one lease on a
 * job. The coordinator's clock (virtual time) is the truth. Each worker:
 *
 * - tries to acquire the lease every second while it has none;
 * - renews when its *own* clock says the renewal point has come, so clock
 *   skew moves renewals and its belief about whether it still holds the lease;
 * - runs 2-second work units: check the lease (optionally), work, then
 *   write the result to storage with its fencing token.
 *
 * Pauses (GC, VM migration) freeze a worker: its events are postponed to
 * the end of the pause. A result that was already computed is written the
 * moment the worker wakes, before its renewal thread notices the lease is
 * gone, which is exactly how stale writes happen in production.
 */

export const WORK_UNIT_MS = 2_000;
export const ACQUIRE_RETRY_MS = 1_000;

const WORKERS = ["A", "B"] as const;
type WorkerId = (typeof WORKERS)[number];

type EventType = "pause" | "acquire" | "renew" | "startWork" | "finishWork";
type Payload = { worker: WorkerId; token?: number };
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type Worker = {
  id: WorkerId;
  pausedUntil: number;
  /** The lease as this worker last heard it from the coordinator. */
  token: number | null;
  expiresAt: number;
  working: boolean;
};

type State = {
  controls: ControlValues;
  workers: Record<WorkerId, Worker>;
  lease: { holder: WorkerId | null; token: number; expiresAt: number };
  storage: { highestToken: number };
  counts: {
    accepted: number;
    unsafe: number;
    fenced: number;
    handovers: number;
    pauses: number;
  };
};

const PRIORITY = {
  pause: 0, // fault transitions first
  finishWork: 5, // a write already in flight lands before anything else
  renew: 10,
  acquire: 20,
  startWork: 30,
} as const;

function num(controls: ControlValues, id: string): number {
  return Number(controls[id]);
}

const ttlMs = (state: State) => num(state.controls, "leaseTtl") * 1_000;

/** The worker's own wall clock: true time plus skew (worker A only). */
function localNow(state: State, worker: Worker, now: number): number {
  return worker.id === "A" ? now + num(state.controls, "skewA") * 1_000 : now;
}

function believesHolding(state: State, worker: Worker, now: number): boolean {
  return worker.token !== null && localNow(state, worker, now) < worker.expiresAt;
}

function schedule(context: Context, type: EventType, at: number, payload: Payload): void {
  context.schedule({ at: Math.max(at, context.now), priority: PRIORITY[type], type, payload });
}

function scheduleRenewal(state: State, worker: Worker, context: Context): void {
  const fraction = Number(state.controls.renewAt);
  const renewAtLocal = worker.expiresAt - (1 - fraction) * ttlMs(state);
  // At least 1 ms: a renewal never runs in the same instant it was scheduled.
  const delay = Math.max(1, Math.round(renewAtLocal - localNow(state, worker, context.now)));
  schedule(context, "renew", context.now + delay, { worker: worker.id, token: worker.token! });
}

function loseLease(worker: Worker, context: Context): void {
  worker.token = null;
  worker.working = false;
  schedule(context, "acquire", context.now + ACQUIRE_RETRY_MS, { worker: worker.id });
}

function schedulePause(state: State, worker: Worker, context: Context): void {
  const perMinute = num(state.controls, "pausesPerMinute");
  if (perMinute <= 0) return;
  const gap = exponentialMs(context.random(`pauses-${worker.id}`), 60_000 / perMinute);
  schedule(context, "pause", context.now + gap, { worker: worker.id });
}

/** What the lab workspace draws (#87). Presentation only: runs never read it. */
const EXPIRING_LEASE_TOPOLOGY: TopologySpec = {
  description: "Two workers compete for one lease held by a coordinator, acquiring and renewing it by their own clocks. Each worker writes its results to storage with its fencing token.",
  width: 760,
  height: 240,
  nodes: [
    { id: "worker-a", label: "Worker A", kind: "worker", x: 100, y: 60 },
    { id: "worker-b", label: "Worker B", kind: "worker", x: 100, y: 180 },
    { id: "lease", label: "Lease coordinator", kind: "state", x: 380, y: 120, metrics: ["token", "handovers", "pauses"] },
    { id: "storage", label: "Storage", kind: "database", x: 660, y: 120, metrics: ["accepted", "unsafe", "fenced", "productivity"] },
  ],
  edges: [
    { from: "worker-a", to: "lease", label: "acquire, renew", kind: "normal" },
    { from: "worker-b", to: "lease", label: "acquire, renew", kind: "normal" },
    { from: "worker-a", to: "storage", label: "write + token", kind: "normal", via: [[660, 30]], labelAt: [520, 30] },
    { from: "worker-b", to: "storage", label: "write + token", kind: "normal", via: [[660, 215]], labelAt: [520, 215] },
  ],
};

export const expiringLeaseModel: SimulationModel<State, EventType, Payload> = {
  id: "expiring-lease",
  version: 1,

  controls: [
    { id: "leaseTtl", label: "Lease length", kind: "range", min: 2, max: 30, step: 1, unit: "s", default: 10 },
    {
      id: "renewAt",
      label: "Renew the lease at",
      kind: "choice",
      options: [
        { value: "0.33", label: "A third of the lease" },
        { value: "0.5", label: "Half of the lease" },
        { value: "0.9", label: "90% of the lease (late)" },
      ],
      default: "0.33",
    },
    { id: "pausesPerMinute", label: "Worker pauses", kind: "range", min: 0, max: 6, step: 1, unit: "per minute", default: 2 },
    { id: "pauseSeconds", label: "Average pause length", kind: "range", min: 1, max: 30, step: 1, unit: "s", default: 12 },
    { id: "skewA", label: "Worker A's clock offset", kind: "range", min: -30, max: 30, step: 5, unit: "s", default: 0 },
    {
      id: "selfCheck",
      label: "Workers check their lease before each work unit",
      kind: "choice",
      options: [
        { value: "yes", label: "Yes, with their own clock" },
        { value: "no", label: "No" },
      ],
      default: "yes",
    },
    {
      id: "fencing",
      label: "Storage checks fencing tokens",
      kind: "choice",
      options: [
        { value: "no", label: "No: accept every write" },
        { value: "yes", label: "Yes: new holders register their token; older tokens are rejected" },
      ],
      default: "no",
    },
  ],

  metrics: [
    { id: "token", label: "Current fencing token", unit: "", description: "Increases each time the lease changes hands." },
    { id: "accepted", label: "Writes accepted", unit: "writes", description: "Results storage accepted." },
    { id: "unsafe", label: "Unsafe writes", unit: "writes", description: "Accepted writes from a worker after the lease had moved on to a newer token." },
    { id: "fenced", label: "Stale writes rejected", unit: "writes", description: "Writes storage rejected for an old fencing token." },
    { id: "handovers", label: "Lease handovers", unit: "", description: "Times the lease moved to a different worker." },
    { id: "pauses", label: "Worker pauses", unit: "", description: "Stop-the-world pauses so far." },
    { id: "productivity", label: "Useful work", unit: "%", description: "Safe accepted writes out of the most one worker could make.", denominator: "the most safe writes one worker could make in the time so far" },
  ],

  topology: EXPIRING_LEASE_TOPOLOGY,
  init(context, controls) {
    const worker = (id: WorkerId): Worker => ({ id, pausedUntil: 0, token: null, expiresAt: 0, working: false });
    const state: State = {
      controls,
      workers: { A: worker("A"), B: worker("B") },
      lease: { holder: null, token: 0, expiresAt: 0 },
      storage: { highestToken: 0 },
      counts: { accepted: 0, unsafe: 0, fenced: 0, handovers: 0, pauses: 0 },
    };
    // A asks first; B starts half a second later.
    schedule(context, "acquire", 0, { worker: "A" });
    schedule(context, "acquire", 500, { worker: "B" });
    for (const id of WORKERS) schedulePause(state, state.workers[id], context);
    return state;
  },

  handle(state, event: Event, context) {
    const worker = state.workers[event.payload.worker];
    const now = event.at;

    if (event.type === "pause") {
      state.counts.pauses++;
      const length = exponentialMs(context.random(`pause-length-${worker.id}`), num(state.controls, "pauseSeconds") * 1_000);
      worker.pausedUntil = Math.max(worker.pausedUntil, now + length);
      schedulePause(state, worker, context);
      return;
    }

    // A paused worker does nothing until it wakes.
    if (now < worker.pausedUntil) {
      schedule(context, event.type, worker.pausedUntil, event.payload);
      return;
    }

    const lease = state.lease;
    switch (event.type) {
      case "acquire": {
        if (worker.token !== null) return;
        if (lease.holder === null || now >= lease.expiresAt) {
          if (lease.holder !== null && lease.holder !== worker.id) state.counts.handovers++;
          lease.holder = worker.id;
          lease.token++;
          lease.expiresAt = now + ttlMs(state);
          worker.token = lease.token;
          worker.expiresAt = lease.expiresAt;
          // With fencing, a new holder registers its token with storage
          // first, so older tokens are rejected even before its first write.
          if (state.controls.fencing === "yes") {
            state.storage.highestToken = Math.max(state.storage.highestToken, lease.token);
          }
          scheduleRenewal(state, worker, context);
          worker.working = true;
          schedule(context, "startWork", now, { worker: worker.id });
        } else {
          schedule(context, "acquire", now + ACQUIRE_RETRY_MS, { worker: worker.id });
        }
        return;
      }
      case "renew": {
        if (worker.token === null || event.payload.token !== worker.token) return; // stale timer
        if (!believesHolding(state, worker, now)) {
          loseLease(worker, context); // its own clock says the lease is over
          return;
        }
        if (lease.holder === worker.id && lease.token === worker.token && now < lease.expiresAt) {
          lease.expiresAt = now + ttlMs(state);
          worker.expiresAt = lease.expiresAt;
          scheduleRenewal(state, worker, context);
        } else {
          loseLease(worker, context);
        }
        return;
      }
      case "startWork": {
        if (!worker.working || worker.token === null) return;
        if (state.controls.selfCheck === "yes" && !believesHolding(state, worker, now)) {
          loseLease(worker, context);
          return;
        }
        schedule(context, "finishWork", now + WORK_UNIT_MS, { worker: worker.id, token: worker.token });
        return;
      }
      case "finishWork": {
        const token = event.payload.token!;
        if (state.controls.fencing === "yes" && token < state.storage.highestToken) {
          state.counts.fenced++;
        } else {
          state.storage.highestToken = Math.max(state.storage.highestToken, token);
          state.counts.accepted++;
          // The lease has already been granted to someone newer.
          if (token < lease.token) state.counts.unsafe++;
        }
        if (worker.working && worker.token === token) {
          schedule(context, "startWork", now, { worker: worker.id });
        }
        return;
      }
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state, now) {
    const possible = Math.floor(now / WORK_UNIT_MS);
    const safe = state.counts.accepted - state.counts.unsafe;
    return {
      token: state.lease.token,
      accepted: state.counts.accepted,
      unsafe: state.counts.unsafe,
      fenced: state.counts.fenced,
      handovers: state.counts.handovers,
      pauses: state.counts.pauses,
      productivity: possible === 0 ? null : Math.round((safe / possible) * 1000) / 10,
    };
  },
};
