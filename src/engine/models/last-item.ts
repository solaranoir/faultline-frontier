import type { TopologySpec } from "../topology";
import { exponentialMs } from "../random";
import type { ControlValues, ModelContext, SimulationModel } from "../model";
import type { ScheduledEvent } from "../scheduler";

/**
 * The Last Item Problem (#50, #27): buyers race for a small stock of
 * antenna kits across several app servers.
 *
 * Checkout: reserve a unit, take payment, confirm. The reservation step is
 * where overselling happens:
 * - "check-then-write" reads the stock, works for a moment, then writes the
 *   value it read minus one (a lost update when two buyers overlap);
 * - "lock" does the same under a lock that only serializes checkouts on the
 *   same server (like asyncio.Lock);
 * - "conditional" decrements in one statement (UPDATE ... WHERE stock > 0).
 *
 * A failed payment must release the unit. The release can fail too: tried
 * once, a failed release strands the unit; durable compensation retries it.
 * A lost confirmation makes the client retry the whole checkout; without an
 * idempotency key that is a second order.
 */

export const INITIAL_STOCK = 20;
export const BUYERS_PER_SECOND = 10;
export const CLIENT_RETRY_MS = 1_000;
export const RELEASE_RETRY_MS = 500;
const THINK_MEAN_MS = 20;
const PAYMENT_MEAN_MS = 300;

type EventType = "arrive" | "write" | "paid" | "release" | "retry";
type Payload = { buyer: number; server?: number; seen?: number } | null;
type Context = ModelContext<EventType, Payload>;
type Event = ScheduledEvent<EventType, Payload>;

type State = {
  controls: ControlValues;
  /** The stock column as stored (it can drift from reality with lost updates). */
  stock: number;
  /** Units actually promised to buyers: reserved, confirmed or stranded. */
  claimed: number;
  nextBuyer: number;
  /** Per-server lock: busy flag and checkouts waiting for it. */
  locks: { busy: boolean; waiting: number[] }[];
  /** Orders confirmed per buyer. */
  orders: Map<number, number>;
  /** Buyers whose checkout succeeded under an idempotency key. */
  keyed: Set<number>;
  counts: {
    soldOut: number;
    paymentFailures: number;
    stranded: number;
    releaseRetries: number;
  };
};

const PRIORITY = { paid: 10, release: 15, write: 20, retry: 25, arrive: 30 } as const;

function num(controls: ControlValues, id: string): number {
  return Number(controls[id]);
}

function chance(context: Context, stream: string, percent: number): boolean {
  return context.random(stream)() * 100 < percent;
}

function schedule(context: Context, type: EventType, at: number, payload: Payload): void {
  context.schedule({ at, priority: PRIORITY[type], type, payload });
}

function servers(state: State): number {
  return num(state.controls, "servers");
}

function reserve(state: State, buyer: number, context: Context): void {
  state.claimed++;
  const payTime = exponentialMs(context.random("payment"), PAYMENT_MEAN_MS);
  schedule(context, "paid", context.now + payTime, { buyer });
}

/** Start a checkout: try to take one unit of stock. */
function checkout(state: State, buyer: number, context: Context): void {
  // With an idempotency key, a retry of a completed checkout returns it.
  if (state.controls.idempotencyKey === "yes" && state.keyed.has(buyer)) return;

  const server = buyer % servers(state);
  const strategy = state.controls.reservation;

  if (strategy === "conditional") {
    if (state.stock > 0) {
      state.stock--;
      reserve(state, buyer, context);
    } else {
      state.counts.soldOut++;
    }
    return;
  }

  if (strategy === "lock") {
    const lock = state.locks[server];
    if (lock.busy) {
      lock.waiting.push(buyer);
      return;
    }
    lock.busy = true;
  }
  readThenWrite(state, buyer, server, context);
}

function readThenWrite(state: State, buyer: number, server: number, context: Context): void {
  const seen = state.stock;
  if (seen <= 0) {
    state.counts.soldOut++;
    unlock(state, server, context);
    return;
  }
  const think = exponentialMs(context.random("think"), THINK_MEAN_MS);
  schedule(context, "write", context.now + think, { buyer, server, seen });
}

function unlock(state: State, server: number, context: Context): void {
  if (state.controls.reservation !== "lock") return;
  const lock = state.locks[server];
  const next = lock.waiting.shift();
  if (next === undefined) {
    lock.busy = false;
  } else {
    readThenWrite(state, next, server, context);
  }
}

function release(state: State, buyer: number, context: Context): void {
  if (chance(context, "release-failure", num(state.controls, "releaseFailure"))) {
    if (state.controls.compensation === "durable") {
      state.counts.releaseRetries++;
      schedule(context, "release", context.now + RELEASE_RETRY_MS, { buyer });
    } else {
      state.counts.stranded++; // nobody will try again: the unit is stuck
    }
    return;
  }
  state.stock++;
  state.claimed--;
}

/** What the lab workspace draws (#87). Presentation only: runs never read it. */
const LAST_ITEM_TOPOLOGY: TopologySpec = {
  description: "Buyers check out through several app servers. A checkout reserves a unit of stock, then charges a payment; a failed payment releases the unit.",
  width: 700,
  height: 220,
  nodes: [
    { id: "buyers", label: "Buyers", kind: "client", x: 90, y: 110, metrics: ["soldOut"] },
    { id: "servers", label: "App servers", kind: "service", x: 320, y: 110, metrics: ["duplicates"] },
    { id: "stock", label: "Stock", kind: "database", x: 570, y: 50, metrics: ["stock", "sold", "oversold", "stranded"] },
    { id: "payments", label: "Payments", kind: "service", x: 570, y: 170, metrics: ["paymentFailures", "releaseRetries"] },
  ],
  edges: [
    { from: "buyers", to: "servers", label: "checkout", kind: "normal" },
    { from: "servers", to: "stock", label: "reserve, release", kind: "normal" },
    { from: "servers", to: "payments", label: "charge", kind: "normal" },
  ],
};

export const lastItemModel: SimulationModel<State, EventType, Payload> = {
  id: "last-item",
  version: 1,

  controls: [
    { id: "servers", label: "App servers", kind: "range", min: 1, max: 4, step: 1, unit: "servers", default: 2 },
    {
      id: "reservation",
      label: "How a checkout takes a unit",
      kind: "choice",
      options: [
        { value: "check-then-write", label: "Read the stock, check it, write stock − 1" },
        { value: "lock", label: "The same, under an in-process lock (asyncio.Lock)" },
        { value: "conditional", label: "One conditional update: UPDATE … WHERE stock > 0" },
      ],
      default: "check-then-write",
    },
    { id: "paymentFailure", label: "Payments that fail", kind: "range", min: 0, max: 50, step: 5, unit: "%", default: 20 },
    { id: "releaseFailure", label: "Releases that fail", kind: "range", min: 0, max: 50, step: 5, unit: "%", default: 30 },
    {
      id: "compensation",
      label: "After a failed payment",
      kind: "choice",
      options: [
        { value: "once", label: "Release the unit once" },
        { value: "durable", label: "Record the release and retry it until it succeeds" },
      ],
      default: "once",
    },
    { id: "lostResponses", label: "Confirmations lost on the way back", kind: "range", min: 0, max: 30, step: 5, unit: "%", default: 10 },
    {
      id: "idempotencyKey",
      label: "Client retries carry an idempotency key",
      kind: "choice",
      options: [
        { value: "no", label: "No: a retry is a new checkout" },
        { value: "yes", label: "Yes: a retry returns the original order" },
      ],
      default: "no",
    },
  ],

  metrics: [
    { id: "stock", label: "Stock column", unit: "", description: "What the database says is left." },
    { id: "sold", label: "Orders confirmed", unit: "orders", description: "Paid and confirmed orders." },
    { id: "oversold", label: "Oversold", unit: "units", description: "Units promised beyond the 20 in the warehouse." },
    { id: "duplicates", label: "Duplicate orders", unit: "orders", description: "Extra orders from buyers who were charged more than once." },
    { id: "stranded", label: "Stranded units", unit: "units", description: "Units held by a failed release that nobody will retry." },
    { id: "soldOut", label: "Turned away", unit: "buyers", description: "Checkouts that found no stock." },
    { id: "paymentFailures", label: "Failed payments", unit: "", description: "Payments that failed and needed a release." },
    { id: "releaseRetries", label: "Release retries", unit: "", description: "Failed releases retried by durable compensation." },
  ],

  topology: LAST_ITEM_TOPOLOGY,
  init(context, controls) {
    const state: State = {
      controls,
      stock: INITIAL_STOCK,
      claimed: 0,
      nextBuyer: 0,
      locks: Array.from({ length: 4 }, () => ({ busy: false, waiting: [] })),
      orders: new Map(),
      keyed: new Set(),
      counts: { soldOut: 0, paymentFailures: 0, stranded: 0, releaseRetries: 0 },
    };
    schedule(context, "arrive", exponentialMs(context.random("arrivals"), 1_000 / BUYERS_PER_SECOND), null);
    return state;
  },

  handle(state, event: Event, context) {
    const now = event.at;
    switch (event.type) {
      case "arrive": {
        checkout(state, state.nextBuyer++, context);
        schedule(context, "arrive", now + exponentialMs(context.random("arrivals"), 1_000 / BUYERS_PER_SECOND), null);
        return;
      }
      case "write": {
        // Blind write of the value read earlier: overlapping checkouts lose updates.
        const { buyer, server, seen } = event.payload!;
        state.stock = seen! - 1;
        reserve(state, buyer, context);
        unlock(state, server!, context);
        return;
      }
      case "paid": {
        const { buyer } = event.payload!;
        if (chance(context, "payment-failure", num(state.controls, "paymentFailure"))) {
          state.counts.paymentFailures++;
          release(state, buyer, context);
          return;
        }
        state.orders.set(buyer, (state.orders.get(buyer) ?? 0) + 1);
        if (state.controls.idempotencyKey === "yes") state.keyed.add(buyer);
        if (chance(context, "lost-response", num(state.controls, "lostResponses"))) {
          schedule(context, "retry", now + CLIENT_RETRY_MS, { buyer });
        }
        return;
      }
      case "release":
        release(state, event.payload!.buyer, context);
        return;
      case "retry":
        checkout(state, event.payload!.buyer, context);
        return;
    }
  },

  applyControls(state, controls) {
    state.controls = controls;
  },

  measure(state) {
    let sold = 0;
    let duplicates = 0;
    for (const count of state.orders.values()) {
      sold += count;
      duplicates += count - 1;
    }
    return {
      stock: state.stock,
      sold,
      oversold: Math.max(0, state.claimed - INITIAL_STOCK),
      duplicates,
      stranded: state.counts.stranded,
      soldOut: state.counts.soldOut,
      paymentFailures: state.counts.paymentFailures,
      releaseRetries: state.counts.releaseRetries,
    };
  },
};
