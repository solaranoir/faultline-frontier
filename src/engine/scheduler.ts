/**
 * Deterministic event queue in virtual time.
 *
 * Order: virtual time, then priority (lower first), then insertion order.
 * Scheduling into the past is an error, as is scheduling at the current
 * time with a priority that should already have run.
 *
 * The queue is a binary heap. The order is total (no two events share a
 * sequence number), so the heap always yields the same order a stable sort
 * would, and trace hashes don't depend on the data structure.
 */
export type EventDraft<Type extends string = string, Payload = unknown> = {
  at: number;
  priority: number;
  type: Type;
  payload: Payload;
};

export type ScheduledEvent<
  Type extends string = string,
  Payload = unknown,
> = EventDraft<Type, Payload> & { sequence: number; id: string };

/**
 * The 7.4 priorities (ENGINE.md). At the same instant a fault transition
 * runs first, and a response at the exact deadline beats its timeout.
 * Models written before 7.4 keep their own numbers.
 */
export const PRIORITY = {
  fault: 0,
  response: 10,
  timeout: 20,
  dispatch: 30,
  /** Engine bookkeeping (metric samples) runs after model events. */
  engine: 90,
} as const;

export type Budgets = {
  maxProcessedEvents: number;
  maxPendingEvents: number;
  horizonMs: number;
  /**
   * Serialized size of what a run keeps (samples and commands), counted as
   * it grows. Not a JS heap guarantee (ENGINE.md).
   */
  maxRetainedBytes: number;
};

export const DEFAULT_BUDGETS: Budgets = {
  maxProcessedEvents: 25_000,
  maxPendingEvents: 10_000,
  horizonMs: 600_000,
  maxRetainedBytes: 32 * 1024 * 1024,
};

/**
 * The rest of the 7.4 budgets (ENGINE.md, phase4-gate.md). The worker
 * controller enforces one active run; the others belong to the tickets that
 * add what they limit: nodes to topology (#103, #87), import size and
 * retained comparisons to records (#105).
 */
export const LAB_LIMITS = {
  maxNodes: 30,
  maxImportBytes: 10 * 1024 * 1024,
  maxActiveRuns: 1,
  maxComparisonRecords: 2,
} as const;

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
  private heap: E[] = [];
  /** Ids cancelled while still in the heap; skipped when they surface. */
  private cancelled = new Set<string>();
  private nextSequence = 0;
  private lastPriority = -Infinity;
  now = 0;
  processed = 0;

  readonly budgets: Budgets;

  constructor(budgets: Budgets = DEFAULT_BUDGETS) {
    this.budgets = budgets;
  }

  /** Events still to run. Cancelled events don't count. */
  get pending(): number {
    return this.heap.length - this.cancelled.size;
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
    if (this.pending >= this.budgets.maxPendingEvents) {
      throw new BudgetExceeded("maxPendingEvents");
    }

    const sequence = this.nextSequence++;
    const event = { ...draft, sequence, id: `e${sequence}` } as E;
    this.push(event);
    return event;
  }

  /**
   * Cancel a pending event by its id, such as a timeout whose response has
   * arrived. Returns false if it already ran, was cancelled, or never existed.
   */
  cancel(id: string): boolean {
    if (this.cancelled.has(id)) return false;
    if (!this.heap.some((event) => event.id === id)) return false;
    this.cancelled.add(id);
    return true;
  }

  /** The next event's time, or undefined when the queue is empty. */
  peekTime(): number | undefined {
    this.dropCancelledTop();
    return this.heap[0]?.at;
  }

  /** Remove and return the next event. */
  next(): E | undefined {
    this.dropCancelledTop();
    const event = this.heap[0];
    if (!event) return undefined;
    if (this.processed >= this.budgets.maxProcessedEvents) {
      throw new BudgetExceeded("maxProcessedEvents");
    }
    if (event.at > this.budgets.horizonMs) {
      throw new BudgetExceeded("horizonMs");
    }
    this.pop();
    this.now = event.at;
    this.lastPriority = event.priority;
    this.processed++;
    return event;
  }

  private dropCancelledTop(): void {
    while (this.heap.length > 0 && this.cancelled.has(this.heap[0].id)) {
      this.cancelled.delete(this.heap[0].id);
      this.pop();
    }
  }

  private push(event: E): void {
    const heap = this.heap;
    heap.push(event);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!before(heap[index], heap[parent])) break;
      [heap[index], heap[parent]] = [heap[parent], heap[index]];
      index = parent;
    }
  }

  private pop(): void {
    const heap = this.heap;
    const last = heap.pop()!;
    if (heap.length === 0) return;
    heap[0] = last;
    let index = 0;
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let smallest = index;
      if (left < heap.length && before(heap[left], heap[smallest]))
        smallest = left;
      if (right < heap.length && before(heap[right], heap[smallest]))
        smallest = right;
      if (smallest === index) return;
      [heap[index], heap[smallest]] = [heap[smallest], heap[index]];
      index = smallest;
    }
  }
}
