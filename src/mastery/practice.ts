import type { ModuleConcepts } from "../content/concept-map";
import type { ConceptId } from "../content/concepts";
import { expeditionTests } from "../content/expeditions/concepts";
import type { Progress } from "../progress/progress-schema";
import type { ItemKind } from "./evidence";
import type { ConceptMastery } from "./mastery";
import { isOpen, type Mistake } from "./mistakes";

/**
 * Recommended practice (ADR 0004 §6, #168). Pure and deterministic: the same
 * inputs always give the same list. Every item points at an existing graded
 * activity or lesson (practice never invents work) and carries the reason it
 * was chosen.
 *
 * Reason codes follow 7.5's Trail Guide vocabulary where the meaning matches
 * (docs/design/phase5/starter/graph.ts); `revisit-mistake` is new, because
 * the Trail Guide has no item-level mistakes. Ordering also follows it: reason
 * priority, then trail order, then ID.
 */

export const PRACTICE_REASONS = [
  "revisit-mistake",
  "review-foundation",
  "apply-concept",
  "resume-mission",
  "start-exploration",
] as const;
export type PracticeReasonCode = (typeof PRACTICE_REASONS)[number];

export type ActivityKind = "quiz" | "challenge" | "lab" | "lesson" | "expedition";

export type PracticeActivity = { slug: string; kind: ActivityKind; path: string };

export type PracticeReason =
  /** An item missed and not yet answered correctly since. */
  | { code: "revisit-mistake"; mistake: Pick<Mistake, "kind" | "itemId" | "missedAt" | "misses"> }
  /** A concept that was demonstrated, then missed: practise where it was missed. */
  | { code: "review-foundation"; conceptId: ConceptId }
  /** A concept answered correctly in quizzes but not yet shown in practical work. */
  | { code: "apply-concept"; conceptId: ConceptId }
  /** The next unfinished lesson on the trail, already started. */
  | { code: "resume-mission" }
  /** The next lesson on the trail, not yet started. */
  | { code: "start-exploration" };

export type Practice = { activity: PracticeActivity; reason: PracticeReason };

/** What exists for each module, in trail order. */
export type PracticeCatalog = ReadonlyArray<{
  slug: string;
  hasQuiz: boolean;
  hasChallenge: boolean;
  hasLab: boolean;
}>;

export const MAX_PRACTICE = 5;

const ACTIVITY_OF: Record<ItemKind, ActivityKind> = { quiz: "quiz", test: "challenge", goal: "lab", expedition: "expedition" };

export function activityFor(slug: string, kind: ActivityKind): PracticeActivity {
  const path =
    kind === "expedition" ? `/expeditions/${slug}` : kind === "lesson" ? `/lessons/${slug}` : `/lessons/${slug}/${kind}`;
  return { slug, kind, path };
}

/** Every concept an activity assesses (for "today's bounty covers this too"). */
export function activityConcepts(
  conceptMap: Readonly<Record<string, ModuleConcepts>>,
  slug: string,
  kind: ActivityKind
): ConceptId[] {
  if (kind === "expedition") return [...new Set(Object.values(expeditionTests[slug] ?? {}).flatMap((t) => t.concepts))].sort();
  const module = conceptMap[slug];
  if (!module) return [];
  const lists =
    kind === "lesson"
      ? [module.lesson]
      : Object.values(kind === "quiz" ? module.quiz : kind === "challenge" ? module.tests : module.goals);
  return [...new Set(lists.flat())].sort();
}

export function recommendPractice(input: {
  mastery: readonly ConceptMastery[];
  mistakes: readonly Mistake[];
  progress: Progress;
  catalog: PracticeCatalog;
  conceptMap: Readonly<Record<string, ModuleConcepts>>;
  limit?: number;
}): Practice[] {
  const { mastery, mistakes, progress, catalog, conceptMap, limit = MAX_PRACTICE } = input;
  const trailIndex = new Map(catalog.map((module, index) => [module.slug, index]));
  const order = (slug: string) => trailIndex.get(slug) ?? Number.MAX_SAFE_INTEGER;
  const candidates: Array<Practice & { rank: number; tie: string }> = [];
  const add = (practice: Practice, rank: number, tie: string) => candidates.push({ ...practice, rank, tie });

  // 1. Open mistakes (in trail order, then oldest first).
  for (const mistake of mistakes.filter(isOpen)) {
    const { kind, itemId, missedAt, misses } = mistake;
    add(
      { activity: activityFor(mistake.slug, ACTIVITY_OF[kind]), reason: { code: "revisit-mistake", mistake: { kind, itemId, missedAt, misses } } },
      order(mistake.slug),
      `${missedAt}|${mistake.key}`
    );
  }

  // 2. Concepts needing review: practise where the latest miss was.
  for (const concept of mastery) {
    const miss = concept.because.miss;
    if (concept.state !== "needs-review" || !miss) continue;
    add(
      { activity: activityFor(miss.slug, ACTIVITY_OF[miss.kind]), reason: { code: "review-foundation", conceptId: concept.conceptId } },
      order(miss.slug),
      concept.conceptId
    );
  }

  // 3. Concepts shown only in quizzes: the first practical activity that assesses them.
  for (const concept of mastery) {
    if (concept.state !== "practising" || !concept.because.quiz || concept.because.practical) continue;
    const target = catalog.find(
      (module) =>
        (module.hasChallenge && activityConcepts(conceptMap, module.slug, "challenge").includes(concept.conceptId)) ||
        (module.hasLab && activityConcepts(conceptMap, module.slug, "lab").includes(concept.conceptId))
    );
    if (!target) continue;
    const kind: ActivityKind =
      target.hasChallenge && activityConcepts(conceptMap, target.slug, "challenge").includes(concept.conceptId) ? "challenge" : "lab";
    add({ activity: activityFor(target.slug, kind), reason: { code: "apply-concept", conceptId: concept.conceptId } }, order(target.slug), concept.conceptId);
  }

  // 4. The next unfinished lesson on the trail.
  const next = catalog.find((module) => !progress.lessons[module.slug]?.lessonCompletedAt);
  if (next) {
    const started = Boolean(progress.lessons[next.slug]);
    add({ activity: activityFor(next.slug, "lesson"), reason: { code: started ? "resume-mission" : "start-exploration" } }, order(next.slug), next.slug);
  }

  const priority = (practice: Practice) => PRACTICE_REASONS.indexOf(practice.reason.code);
  candidates.sort((a, b) => priority(a) - priority(b) || a.rank - b.rank || (a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0));

  // One entry per activity, keeping its most important reason.
  const seen = new Set<string>();
  const list: Practice[] = [];
  for (const { activity, reason } of candidates) {
    if (seen.has(activity.path)) continue;
    seen.add(activity.path);
    list.push({ activity, reason });
    if (list.length === limit) break;
  }
  return list;
}
