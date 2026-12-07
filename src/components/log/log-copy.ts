import { conceptMap } from "../../content/concept-map";
import { conceptsById, type ConceptId } from "../../content/concepts";
import { expeditionLinks } from "../../content/expeditions/catalog";
import { expeditionTests } from "../../content/expeditions/concepts";
import { labsByLesson } from "../../content/labs";
import { getLearningModule } from "../../content/registry";
import type { ItemEvidence, ItemKind } from "../../mastery/evidence";
import type { ConceptMastery, MasteryState } from "../../mastery/mastery";
import type { ActivityKind, Practice } from "../../mastery/practice";

/**
 * Wording for the Marshal's Log (issue 171). Plain and factual: mistakes are
 * framed as practice, and there are no scores, streaks or guilt (7.6).
 */

export const STATE_NAMES: Record<MasteryState, string> = {
  "not-started": "Not started",
  practising: "Practising",
  "needs-review": "Needs review",
  demonstrated: "Demonstrated",
};

export const ACTIVITY_NAMES: Record<ActivityKind, string> = {
  quiz: "Quiz",
  challenge: "Coding challenge",
  lab: "Lab",
  lesson: "Lesson",
  expedition: "Expedition",
};

const ACTIONS: Record<ActivityKind, string> = {
  quiz: "Retake the quiz",
  challenge: "Open the challenge",
  lab: "Run the lab",
  lesson: "Go to the lesson",
  expedition: "Open the expedition",
};

export const ITEM_KIND_ACTIVITY: Record<ItemKind, ActivityKind> = { quiz: "quiz", test: "challenge", goal: "lab", expedition: "expedition" };

/** The title of what an activity belongs to: its lesson, or for an expedition, the expedition. */
export const lessonTitle = (slug: string, kind?: ActivityKind | ItemKind) =>
  (kind === "expedition" ? expeditionLinks.find((l) => l.slug === slug)?.title : getLearningModule(slug)?.lesson.title) ?? slug;
export const conceptTitle = (id: ConceptId) => conceptsById.get(id)?.title ?? id;

/** A short, recognisable name for one quiz question, challenge test or lab goal. */
export function itemTitle(slug: string, kind: ItemKind, itemId: string): string {
  const module = getLearningModule(slug);
  let title: string | undefined;
  if (kind === "quiz") title = module?.quiz?.questions.find((q) => q.id === itemId)?.prompt;
  if (kind === "test") {
    const test = module?.challenge?.tests.find((t) => t.testId === itemId);
    // Hidden tests stay unnamed here too, as on the challenge's results (SubmissionResults).
    title = test?.visibility === "hidden" ? "A hidden test" : test?.name;
  }
  if (kind === "goal") title = labsByLesson[slug]?.goals.find((g) => g.id === itemId)?.description;
  if (kind === "expedition") {
    const test = expeditionTests[slug]?.[itemId];
    title = test?.hidden ? "A hidden test" : test?.name;
  }
  if (!title) return itemId;
  return title.length > 110 ? `${title.slice(0, 107).trimEnd()}…` : title;
}

const titleOf = (item: ItemEvidence) => itemTitle(item.slug, item.kind, item.itemId);

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** The link to an activity, named so it makes sense out of context. */
export function actionLabel(slug: string, kind: ActivityKind): string {
  return `${ACTIONS[kind]}: ${lessonTitle(slug, kind)}`;
}

/** Why a concept is in its state, from the evidence behind it. */
export function masteryWhy({ state, because }: ConceptMastery): string {
  const { quiz, practical, miss, demonstratedAt } = because;
  switch (state) {
    case "not-started":
      return "No results yet.";
    case "demonstrated":
      return `Shown in “${titleOf(practical!)}” and answered correctly in the quiz question “${titleOf(quiz!)}”.`;
    case "needs-review":
      return `Shown on ${formatWhen(demonstratedAt!)}, then missed “${titleOf(miss!)}” on ${formatWhen(miss!.at)}.`;
    case "practising":
      if (quiz) return "Answered correctly in a quiz. Not yet shown in a challenge, lab or expedition.";
      if (practical) return "Shown in a challenge, lab or expedition. Not yet answered correctly in a quiz.";
      return `Last result: missed “${titleOf(miss!)}” on ${formatWhen(miss!.at)}.`;
  }
}

/** Why a piece of practice was recommended. */
export function practiceWhy({ activity, reason }: Practice): string {
  switch (reason.code) {
    case "revisit-mistake": {
      const item = `“${itemTitle(activity.slug, reason.mistake.kind, reason.mistake.itemId)}”`;
      const when = formatWhen(reason.mistake.missedAt);
      return reason.mistake.misses > 1
        ? `You've missed ${item} ${reason.mistake.misses} times, first on ${when}, and haven't got it right since.`
        : `You missed ${item} on ${when} and haven't got it right since.`;
    }
    case "review-foundation":
      return `You'd shown ${conceptTitle(reason.conceptId).toLowerCase()} before, then missed it. This is where you missed it.`;
    case "apply-concept":
      return `You've answered ${conceptTitle(reason.conceptId).toLowerCase()} questions correctly. This puts it into practice.`;
    case "resume-mission":
      return "You've started this lesson. It's the next one on the trail.";
    case "start-exploration":
      return "The next lesson on the trail.";
  }
}

/** The concepts a recommendation is about. */
export function practiceConcepts({ activity, reason }: Practice): ConceptId[] {
  if (reason.code === "review-foundation" || reason.code === "apply-concept") return [reason.conceptId];
  if (reason.code === "revisit-mistake") {
    if (reason.mistake.kind === "expedition") return [...(expeditionTests[activity.slug]?.[reason.mistake.itemId]?.concepts ?? [])];
    const module = conceptMap[activity.slug];
    const table = reason.mistake.kind === "quiz" ? module?.quiz : reason.mistake.kind === "test" ? module?.tests : module?.goals;
    return [...(table?.[reason.mistake.itemId] ?? [])];
  }
  return [];
}
