import type { ModuleConcepts } from "../content/concept-map";
import { expeditionTestConcepts } from "../content/expeditions/concepts";
import { concepts, type ConceptId } from "../content/concepts";
import { byTime, isPractical, type ItemEvidence } from "./evidence";

/**
 * Concept mastery (ADR 0004 §6): states, not scores. Pure and deterministic:
 * no clock, storage or randomness inside; `now` is passed in. Mastery never
 * locks or unlocks anything; it only describes.
 *
 * Walking a concept's evidence in time order:
 * - a correct quiz answer or a correct practical result (a passed challenge
 *   or expedition test, or a met lab goal) is noted;
 * - a miss clears both notes: only evidence after the latest miss counts;
 * - with both noted, the concept is demonstrated.
 *
 * The final state:
 * - not started: no detailed evidence;
 * - demonstrated: a correct quiz answer and a correct practical result, both
 *   since the latest miss;
 * - needs review: demonstrated at some point, but missed since;
 * - practising: anything else.
 */

export const MASTERY_STATES = ["not-started", "practising", "needs-review", "demonstrated"] as const;
export type MasteryState = (typeof MASTERY_STATES)[number];

/** Ordering for "never lowers": not started < practising < needs review < demonstrated. */
export const stateRank = (state: MasteryState) => MASTERY_STATES.indexOf(state);

export type ConceptMastery = {
  conceptId: ConceptId;
  state: MasteryState;
  /** The evidence that explains the state. */
  because: {
    /** The latest correct quiz answer since the latest miss. */
    quiz?: ItemEvidence;
    /** The latest correct practical result since the latest miss. */
    practical?: ItemEvidence;
    /** The latest miss. */
    miss?: ItemEvidence;
    /** When the concept was last demonstrated, if ever. */
    demonstratedAt?: string;
  };
  /** How many results (correct or not) count toward this concept. */
  results: number;
};

type ConceptMap = Readonly<Record<string, ModuleConcepts>>;

function conceptsFor(map: ConceptMap, item: ItemEvidence): readonly ConceptId[] {
  if (item.kind === "expedition") return expeditionTestConcepts(item.slug, item.itemId);
  const module = map[item.slug];
  if (!module) return [];
  const table = item.kind === "quiz" ? module.quiz : item.kind === "test" ? module.tests : module.goals;
  return table[item.itemId] ?? [];
}

export function deriveMastery(
  evidence: readonly ItemEvidence[],
  conceptMap: ConceptMap,
  now: Date
): ConceptMastery[] {
  const cutoff = now.toISOString();
  const byConcept = new Map<ConceptId, ItemEvidence[]>();
  // Evidence stamped after `now` (a skewed clock) is ignored until its time comes.
  for (const item of [...evidence].sort(byTime)) {
    if (item.at > cutoff) continue;
    for (const id of conceptsFor(conceptMap, item)) {
      const list = byConcept.get(id) ?? [];
      list.push(item);
      byConcept.set(id, list);
    }
  }

  return concepts.map(({ id }) => {
    const items = byConcept.get(id) ?? [];
    let quiz: ItemEvidence | undefined;
    let practical: ItemEvidence | undefined;
    let miss: ItemEvidence | undefined;
    let demonstratedAt: string | undefined;
    for (const item of items) {
      if (!item.correct) {
        miss = item;
        quiz = undefined;
        practical = undefined;
        continue;
      }
      if (isPractical(item)) practical = item;
      else quiz = item;
      if (quiz && practical) demonstratedAt = item.at;
    }

    const demonstratedNow = Boolean(quiz && practical);
    const state: MasteryState =
      items.length === 0
        ? "not-started"
        : demonstratedNow
          ? "demonstrated"
          : demonstratedAt
            ? "needs-review"
            : "practising";
    return {
      conceptId: id,
      state,
      because: {
        ...(quiz ? { quiz } : {}),
        ...(practical ? { practical } : {}),
        ...(miss ? { miss } : {}),
        ...(demonstratedAt ? { demonstratedAt } : {}),
      },
      results: items.length,
    };
  });
}
