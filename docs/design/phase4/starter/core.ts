export type Draft = { at: number; priority: number; type: string; payload: Record<string, unknown> };
export type Event = Draft & { sequence: number; id: string };
export class Scheduler {
  private queue: Event[] = []; private seq = 0; private lastPriority = -Infinity;
  now = 0; processed = 0;
  constructor(readonly maxEvents = 25000, readonly maxPending = 10000, readonly horizon = 600000) {}
  schedule(d: Draft): Event {
    if (!Number.isSafeInteger(d.at) || d.at < this.now || !Number.isSafeInteger(d.priority) || (d.at === this.now && d.priority < this.lastPriority)) throw Error('invalid event order');
    if (this.queue.length >= this.maxPending) throw Error('pending-budget');
    const sequence = this.seq++; const e = {...structuredClone(d), sequence, id: `e${sequence}`};
    this.queue.push(e); return structuredClone(e);
  }
  step(): Event | undefined {
    if (!this.queue.length) return undefined;
    if (this.processed >= this.maxEvents) throw Error('event-budget');
    this.queue.sort((a,b)=>a.at-b.at || a.priority-b.priority || a.sequence-b.sequence);
    if (this.queue[0].at > this.horizon) throw Error('horizon-budget');
    const e = this.queue.shift()!; this.now=e.at; this.lastPriority=e.priority; this.processed++; return e;
  }
}
// Version this algorithm; independent named streams, not cryptographic randomness.
export function stream(seed: number, name: string): () => number {
  let x=seed>>>0; for(const ch of name) x=Math.imul(x^ch.charCodeAt(0),16777619)>>>0;
  return ()=>{x=(x+0x6D2B79F5)>>>0; let t=x; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296;};
}
