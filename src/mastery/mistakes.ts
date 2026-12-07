import { byTime, type ItemEvidence, type ItemKind } from "./evidence";

/**
 * Mistakes (ADR 0004 §6): a missed quiz question, failed challenge test or
 * unmet lab goal. A later correct result on the same item resolves it; a
 * miss after that opens a new one. Resolved mistakes stay in the history.
 * Pure.
 */

export type Mistake = {
  key: string;
  slug: string;
  kind: ItemKind;
  itemId: string;
  /** The first miss of this episode. */
  missedAt: string;
  /** The most recent miss of this episode. */
  lastMissedAt: string;
  /** How many times the item was missed in this episode. */
  misses: number;
  /** When a correct result resolved it; absent while unresolved. */
  resolvedAt?: string;
  /** The attempts behind it, misses first, then the one that resolved it. */
  attemptIds: string[];
};

export function deriveMistakes(evidence: readonly ItemEvidence[]): Mistake[] {
  const open = new Map<string, Mistake>();
  const all: Mistake[] = [];
  for (const item of [...evidence].sort(byTime)) {
    const current = open.get(item.key);
    if (!item.correct) {
      if (current) {
        current.lastMissedAt = item.at;
        current.misses += 1;
        if (item.attemptId) current.attemptIds.push(item.attemptId);
      } else {
        const mistake: Mistake = {
          key: item.key,
          slug: item.slug,
          kind: item.kind,
          itemId: item.itemId,
          missedAt: item.at,
          lastMissedAt: item.at,
          misses: 1,
          attemptIds: item.attemptId ? [item.attemptId] : [],
        };
        open.set(item.key, mistake);
        all.push(mistake);
      }
    } else if (current) {
      current.resolvedAt = item.at;
      if (item.attemptId) current.attemptIds.push(item.attemptId);
      open.delete(item.key);
    }
  }
  return all;
}

export const isOpen = (mistake: Mistake) => mistake.resolvedAt === undefined;
