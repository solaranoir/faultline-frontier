import type { TopologySpec } from "../topology";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import type { RandomStream } from "../random";
import type { ScheduledEvent } from "../scheduler";

/**
 * The Stampede at Cache Creek (#56, #42): an API serves reads from a cache
 * in front of a database. The database goes down at OUTAGE_START_MS for a
 * while; the cache goes cold because nothing can refill it. When the
 * database returns, every request misses at once.
 *
 * - The database does its best work with DB_CAPACITY concurrent queries;
 *   beyond that each query slows down in proportion, and a query that would
 *   take longer than STATEMENT_TIMEOUT_MS fails.
 * - The API holds at most `poolSize` connections. A request waits up to
 *   POOL_TIMEOUT_MS for one, then fails.
 * - A shared circuit breaker opens after BREAKER_THRESHOLD consecutive
 *   failures, stays open BREAKER_COOLDOWN_MS, then half-opens: one probe
 *   goes through, everyone else fails fast, and a successful probe closes
 *   it. (The single-probe policy itself is the recovery-stampede lesson's
 *   topic; this lab is about what happens after the breaker closes.)
 *
 * Arrivals are generated in 10 ms ticks to keep the event count bounded.
 */

export const TICK_MS = 10;
export const OUTAGE_START_MS = 10_000;
export const DB_CAPACITY = 8;
export const BASE_QUERY_MS = 250;
export const STATEMENT_TIMEOUT_MS = 2_000;
export const CONNECT_TIMEOUT_MS = 200;
export const POOL_TIMEOUT_MS = 1_000;
export const BREAKER_THRESHOLD = 5;
export const BREAKER_COOLDOWN_MS = 3_000;
export const CACHE_TTL_MS = 10_000;
export const KEYS = 200;
export const HOT_KEYS = 20;
const HIT_MS = 2;
const WINDOW_MS = 5_000;

type EventType = "tick" | "queryDone" | "poolTimeout" | "halfOpen";
type Payload = { key?: number; ok?: boolean; waiterId?: number } | null;
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

/** A database fetch. Background refreshes have no client waiting on them. */
type Waiter = { id: number; key: number; startedAt: number; probe: boolean; background: boolean };

type State = {
  controls: ControlValues;
  cache: Map<number, number>; // key -> expiresAt
  /** Requests waiting on an in-flight fetch for the same key (coalescing). */
  followers: Map<number, number[]>;
  pool: { active: number; queue: number[]; waiters: Map<number, Waiter> };
  nextWaiterId: number;
  breaker: {
    state: "closed" | "open" | "half-open";
    failures: number;
    probeInFlight: boolean;
    opens: number;
    flaps: number;
  };
  outcomes: { atMs: number; ok: boolean; ms: number; hit: boolean }[];
  /** Keys with a background refresh in flight. */
  refreshing: Set<number>;
  counts: {
    poolTimeouts: number;
    queries: number;
    failedFast: number;
    failedAfterRecovery: number;
    stale: number;
  };
};

const PRIORITY = { queryDone: 10, poolTimeout: 20, halfOpen: 25, tick: 30 } as const;

function num(controls: ControlValues, id: string): number {
  return Number(controls[id]);
}

function schedule(context: Context, type: EventType, at: number, payload: Payload): void {
  context.schedule({ at, priority: PRIORITY[type], type, payload });
}

function outageEnd(state: State): number {
  return OUTAGE_START_MS + num(state.controls, "outageSeconds") * 1_000;
}

function databaseDown(state: State, now: number): boolean {
  return now >= OUTAGE_START_MS && now < outageEnd(state);
}

function poisson(random: RandomStream, mean: number): number {
  // Knuth's method; mean per tick is small (at most 3).
  const limit = Math.exp(-mean);
  let count = 0;
  let product = random();
  while (product > limit) {
    count++;
    product *= random();
  }
  return count;
}

function pickKey(random: RandomStream): number {
  return random() < 0.8
    ? Math.floor(random() * HOT_KEYS)
    : HOT_KEYS + Math.floor(random() * (KEYS - HOT_KEYS));
}

function record(state: State, now: number, ok: boolean, ms: number, hit = false): void {
  state.outcomes.push({ atMs: now, ok, ms, hit });
  if (!ok && now >= outageEnd(state)) state.counts.failedAfterRecovery++;
}

function openBreaker(state: State, context: Context): void {
  const breaker = state.breaker;
  breaker.state = "open";
  breaker.failures = 0;
  breaker.probeInFlight = false;
  breaker.opens++;
  if (context.now >= outageEnd(state)) breaker.flaps++;
  schedule(context, "halfOpen", context.now + BREAKER_COOLDOWN_MS, null);
}

function onResult(state: State, ok: boolean, probe: boolean, context: Context): void {
  const breaker = state.breaker;
  if (probe) breaker.probeInFlight = false;
  if (ok) {
    breaker.failures = 0;
    if (breaker.state === "half-open") breaker.state = "closed";
    return;
  }
  if (breaker.state === "half-open") {
    openBreaker(state, context);
    return;
  }
  if (breaker.state === "closed" && ++breaker.failures >= BREAKER_THRESHOLD) {
    openBreaker(state, context);
  }
}

/** Finish one fetch: the leader and any coalesced followers get the result. */
function finish(state: State, waiter: Waiter, ok: boolean, context: Context): void {
  const now = context.now;
  if (ok) state.cache.set(waiter.key, now + CACHE_TTL_MS);
  if (waiter.background) state.refreshing.delete(waiter.key);
  else record(state, now, ok, now - waiter.startedAt);
  for (const startedAt of state.followers.get(waiter.key) ?? []) {
    record(state, now, ok, now - startedAt);
  }
  state.followers.delete(waiter.key);
  onResult(state, ok, waiter.probe, context);
}

function startQuery(state: State, waiter: Waiter, context: Context): void {
  state.pool.active++;
  state.counts.queries++;
  let duration: number;
  let ok: boolean;
  if (databaseDown(state, context.now)) {
    duration = CONNECT_TIMEOUT_MS;
    ok = false;
  } else {
    // Concurrency beyond the database's capacity slows every query.
    const slowdown = Math.max(1, state.pool.active / DB_CAPACITY);
    duration = Math.round(BASE_QUERY_MS * slowdown);
    ok = duration <= STATEMENT_TIMEOUT_MS;
    duration = Math.min(duration, STATEMENT_TIMEOUT_MS);
  }
  state.pool.waiters.set(waiter.id, waiter);
  schedule(context, "queryDone", context.now + duration, { waiterId: waiter.id, ok });
}

/** Pass the breaker, then take a connection or queue for one. */
function fetch(state: State, key: number, background: boolean, context: Context): boolean {
  const now = context.now;
  const breaker = state.breaker;
  let probe = false;
  if (breaker.state === "open") return false;
  if (breaker.state === "half-open") {
    // One probe at a time; everyone else fails fast until it succeeds.
    if (breaker.probeInFlight) return false;
    breaker.probeInFlight = true;
    probe = true;
  }

  const waiter: Waiter = { id: state.nextWaiterId++, key, startedAt: now, probe, background };
  if (background) state.refreshing.add(key);
  else if (state.controls.coalesce === "yes") state.followers.set(key, []);

  if (state.pool.active < num(state.controls, "poolSize")) {
    startQuery(state, waiter, context);
  } else {
    state.pool.queue.push(waiter.id);
    state.pool.waiters.set(waiter.id, waiter);
    schedule(context, "poolTimeout", now + POOL_TIMEOUT_MS, { waiterId: waiter.id });
  }
  return true;
}

function request(state: State, key: number, context: Context): void {
  const now = context.now;
  const expiresAt = state.cache.get(key);
  if (expiresAt !== undefined && now < expiresAt) {
    record(state, now, true, HIT_MS, true);
    return;
  }

  // Serve the expired value now and refresh it once in the background.
  if (expiresAt !== undefined && state.controls.serveStale === "yes") {
    state.counts.stale++;
    record(state, now, true, HIT_MS, true);
    if (!state.refreshing.has(key)) fetch(state, key, true, context);
    return;
  }

  // A fetch for this key is already in flight: wait for it.
  if (state.controls.coalesce === "yes" && state.followers.has(key)) {
    state.followers.get(key)!.push(now);
    return;
  }

  if (!fetch(state, key, false, context)) {
    state.counts.failedFast++;
    record(state, now, false, 0);
  }
}

function drainPool(state: State, context: Context): void {
  const pool = state.pool;
  while (pool.active < num(state.controls, "poolSize") && pool.queue.length > 0) {
    const id = pool.queue.shift()!;
    const waiter = pool.waiters.get(id);
    if (!waiter) continue; // already timed out
    pool.waiters.delete(id);
    startQuery(state, waiter, context);
  }
}

function percentile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  return sorted[Math.max(Math.ceil((q / 100) * sorted.length), 1) - 1];
}

/** What the lab workspace draws (#87). Presentation only: runs never read it. */
const CACHE_CREEK_TOPOLOGY: TopologySpec = {
  description: "Clients read through an API with a cache. A cache miss goes through a shared circuit breaker and waits for a pooled connection to query the database.",
  width: 900,
  height: 150,
  nodes: [
    { id: "clients", label: "Clients", kind: "client", x: 80, y: 75, metrics: ["successRate", "p99", "failedAfterRecovery"] },
    { id: "cache", label: "API cache", kind: "cache", x: 260, y: 75, metrics: ["hitRate", "stale"] },
    { id: "breaker", label: "Circuit breaker", kind: "breaker", x: 440, y: 75, metrics: ["breakerOpen", "opens", "flaps"] },
    { id: "pool", label: "Connection pool", kind: "queue", x: 620, y: 75, metrics: ["poolWaiting", "poolTimeouts"] },
    { id: "database", label: "Database", kind: "database", x: 810, y: 75, metrics: ["dbActive"] },
  ],
  edges: [
    { from: "clients", to: "cache", label: "read", kind: "normal" },
    { from: "cache", to: "breaker", label: "miss", kind: "normal" },
    { from: "breaker", to: "pool", label: "allowed", kind: "normal" },
    { from: "pool", to: "database", label: "query", kind: "normal" },
  ],
};

export const cacheCreekModel: SimulationModel<State, EventType, Payload> = {
  id: "cache-creek",
  version: 1,

  controls: [
    { id: "requestRate", label: "Incoming requests", kind: "range", min: 50, max: 400, step: 25, unit: "req/s", default: 300 },
    { id: "poolSize", label: "Connection pool size", kind: "range", min: 5, max: 100, step: 5, unit: "connections", default: 50 },
    {
      id: "coalesce",
      label: "Coalesce cache misses",
      kind: "choice",
      options: [
        { value: "no", label: "No: every miss queries the database" },
        { value: "yes", label: "Yes: one query per key; other requests wait for it" },
      ],
      default: "no",
    },
    {
      id: "serveStale",
      label: "On an expired entry",
      kind: "choice",
      options: [
        { value: "no", label: "Wait for the database" },
        { value: "yes", label: "Serve the stale value; refresh once in the background" },
      ],
      default: "no",
    },
    { id: "outageSeconds", label: "Database outage", kind: "range", min: 0, max: 20, step: 1, unit: "s", default: 10 },
  ],

  metrics: [
    { id: "successRate", label: "Success rate", unit: "%", description: "Requests answered successfully, last 5 s.", denominator: "requests that finished in the last 5 s" },
    { id: "p99", label: "p99 latency", unit: "ms", description: "99th percentile of successful requests, last 5 s." },
    { id: "hitRate", label: "Served from cache", unit: "%", description: "Requests answered from the cache (fresh or stale), last 5 s.", denominator: "requests that finished in the last 5 s" },
    { id: "stale", label: "Stale answers", unit: "requests", description: "Requests answered with an expired value while it refreshed." },
    { id: "dbActive", label: "Database queries running", unit: "queries", description: "Connections in use right now." },
    { id: "poolWaiting", label: "Waiting for a connection", unit: "requests", description: "Requests queued for the pool." },
    { id: "poolTimeouts", label: "Pool timeouts", unit: "requests", description: "Requests that gave up waiting for a connection." },
    { id: "breakerOpen", label: "Breaker open", unit: "", description: "1 while the breaker is open, otherwise 0." },
    { id: "opens", label: "Breaker openings", unit: "", description: "Times the breaker opened." },
    { id: "flaps", label: "Re-opened after recovery", unit: "", description: "Breaker openings after the database came back." },
    { id: "failedAfterRecovery", label: "Failed after recovery", unit: "requests", description: "Requests that failed after the database came back." },
  ],

  topology: CACHE_CREEK_TOPOLOGY,
  init(context, controls) {
    const state: State = {
      controls,
      cache: new Map(),
      followers: new Map(),
      pool: { active: 0, queue: [], waiters: new Map() },
      nextWaiterId: 0,
      breaker: { state: "closed", failures: 0, probeInFlight: false, opens: 0, flaps: 0 },
      outcomes: [],
      refreshing: new Set(),
      counts: { poolTimeouts: 0, queries: 0, failedFast: 0, failedAfterRecovery: 0, stale: 0 },
    };
    // The cache starts warm.
    for (let key = 0; key < KEYS; key++) {
      const offset = Math.floor(context.random("warm")() * CACHE_TTL_MS);
      state.cache.set(key, offset + 1);
    }
    schedule(context, "tick", TICK_MS, null);
    return state;
  },

  handle(state, event: Event, context) {
    switch (event.type) {
      case "tick": {
        const random = context.random("arrivals");
        const count = poisson(random, (num(state.controls, "requestRate") * TICK_MS) / 1_000);
        for (let i = 0; i < count; i++) request(state, pickKey(context.random("keys")), context);
        schedule(context, "tick", event.at + TICK_MS, null);
        return;
      }
      case "queryDone": {
        const waiter = state.pool.waiters.get(event.payload!.waiterId!)!;
        state.pool.waiters.delete(waiter.id);
        state.pool.active--;
        finish(state, waiter, event.payload!.ok!, context);
        drainPool(state, context);
        return;
      }
      case "poolTimeout": {
        const id = event.payload!.waiterId!;
        const waiter = state.pool.waiters.get(id);
        if (!waiter || !state.pool.queue.includes(id)) return; // already running or done
        state.pool.waiters.delete(id);
        state.pool.queue.splice(state.pool.queue.indexOf(id), 1);
        state.counts.poolTimeouts++;
        finish(state, waiter, false, context);
        return;
      }
      case "halfOpen": {
        if (state.breaker.state === "open") state.breaker.state = "half-open";
        return;
      }
    }
  },

  applyControls(state, controls, context) {
    state.controls = controls;
    drainPool(state, context);
  },

  measure(state, now) {
    const recent = state.outcomes.filter((outcome) => outcome.atMs > now - WINDOW_MS);
    if (recent.length < state.outcomes.length) state.outcomes = recent;
    const ok = recent.filter((outcome) => outcome.ok);
    const latencies = ok.map((outcome) => outcome.ms).sort((a, b) => a - b);
    const pct = (part: number) =>
      recent.length === 0 ? null : Math.round((part / recent.length) * 1000) / 10;

    return {
      successRate: pct(ok.length),
      p99: percentile(latencies, 99),
      hitRate: pct(recent.filter((outcome) => outcome.hit).length),
      dbActive: state.pool.active,
      poolWaiting: state.pool.queue.length,
      stale: state.counts.stale,
      poolTimeouts: state.counts.poolTimeouts,
      breakerOpen: state.breaker.state === "open" ? 1 : 0,
      opens: state.breaker.opens,
      flaps: state.breaker.flaps,
      failedAfterRecovery: state.counts.failedAfterRecovery,
    };
  },
};
