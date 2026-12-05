/**
 * Deterministic event queue in virtual time.
 *
 * Order: virtual time, then priority (lower first), then insertion order.
 * Scheduling into the past is an error, as is scheduling at the current
 * time with a priority that should already have run.
 */
export type EventDraft<Type extends string = string, Payload = unknown> = {
  at: number;
  priority: number;
  type: Type;
  payload: Payload;
};

export type ScheduledEvent<Type extends string = string, Payload = unknown> =
  EventDraft<Type, Payload> & { sequence: number; id: string };

export type Budgets = {
  maxProcessedEvents: number;
  maxPendingEvents: number;
  horizonMs: number;
};

export const DEFAULT_BUDGETS: Budgets = {
  maxProcessedEvents: 25_000,
  maxPendingEvents: 10_000,
  horizonMs: 600_000,
};

export class BudgetExceeded extends Error {
  readonly budget: keyof Budgets;

  constructor(budget: keyof Budgets) {
    super(`Simulation budget exhausted: ${budget}`);
    this.budget = budget;
  }
}

function before(a: ScheduledEvent, b: ScheduledEvent): boolean {
  if (a.at !== b.at) return a.at < b.at;
  if (a.priority !== b.priority) return a.priority < b.priority;
  return a.sequence < b.sequence;
}

export class Scheduler<E extends ScheduledEvent = ScheduledEvent> {
  private queue: E[] = [];
  private nextSequence = 0;
  private lastPriority = -Infinity;
  now = 0;
  processed = 0;

  readonly budgets: Budgets;

  constructor(budgets: Budgets = DEFAULT_BUDGETS) {
    this.budgets = budgets;
  }

  get pending(): number {
    return this.queue.length;
  }

  schedule(draft: Omit<E, "sequence" | "id">): E {
    if (
      !Number.isSafeInteger(draft.at) ||
      !Number.isSafeInteger(draft.priority) ||
      draft.at < this.now ||
      (draft.at === this.now && draft.priority < this.lastPriority)
    ) {
      throw new Error(`invalid event order: ${draft.type} at ${draft.at}`);
    }
    if (this.queue.length >= this.budgets.maxPendingEvents) {
      throw new BudgetExceeded("maxPendingEvents");
    }

    const sequence = this.nextSequence++;
    const event = { ...draft, sequence, id: `e${sequence}` } as E;

    // Binary insertion keeps the queue sorted without re-sorting.
    let low = 0;
    let high = this.queue.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (before(this.queue[middle], event)) low = middle + 1;
      else high = middle;
    }
    this.queue.splice(low, 0, event);
    return event;
  }

  /** The next event's time, or undefined when the queue is empty. */
  peekTime(): number | undefined {
    return this.queue[0]?.at;
  }

  /** Remove and return the next event. */
  next(): E | undefined {
    const event = this.queue[0];
    if (!event) return undefined;
    if (this.processed >= this.budgets.maxProcessedEvents) {
      throw new BudgetExceeded("maxProcessedEvents");
    }
    if (event.at > this.budgets.horizonMs) {
      throw new BudgetExceeded("horizonMs");
    }
    this.queue.shift();
    this.now = event.at;
    this.lastPriority = event.priority;
    this.processed++;
    return event;
  }
}
