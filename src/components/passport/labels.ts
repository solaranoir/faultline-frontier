import { expeditionLinks } from "../../content/expeditions/catalog";
import { labsByLesson } from "../../content/labs";
import { learningModules } from "../../content/registry";
import { competencyDefinitions, LEVEL_LABELS, type EvidenceMatch, type Level } from "../../passport/definitions";
import type { CommitFailure } from "../../passport/persistence/repository";
import type { Evaluation, Status } from "../../passport/rules";
import { parseItem } from "../../passport/rules";
import type { IconName } from "../ui/Icon";

/**
 * The passport's words (7.6, issue 91). Every status is text, never only a
 * colour or a piece of art. Nothing here is a certification claim: the
 * passport is an internal learning record.
 */

export const RECORD_NOTICE =
  "Internal learning record. It reflects work saved in this browser and is not a certification; nothing here is verified by anyone else.";

export const STATUS_LABELS: Readonly<Record<Status, string>> = {
  satisfied: "Met",
  unsatisfied: "Not met yet",
  "insufficient-evidence": "Not enough evidence yet",
  "not-applicable": "Doesn't apply",
};

export const STATUS_ICONS: Readonly<Record<Status, IconName>> = {
  satisfied: "check",
  unsatisfied: "minus",
  "insufficient-evidence": "clock",
  "not-applicable": "info",
};

export const levelLabel = (level: Level | null) => (level ? LEVEL_LABELS[level] : "Not yet assessed");

export const DRAFT_LABEL = "Draft: not yet earnable";

/** On every print (issue 119; kit IMPORT-EXPORT). */
export const PRINT_DISCLAIMER = "Internal learning record: not independently authenticated or externally accredited, and not a certification.";

/** A passport page's document title. */
export const pageTitle = (section: string) => `${section} · Field Passport`;

/** An imported award (decision issue 383, item 2): kept as history, never counted here. */
export const IMPORTED_AWARD_LABEL = "Imported, historical: not verified here";

const competencyTitles = new Map<string, string>(competencyDefinitions.map((definition) => [definition.id, definition.title]));
export const competencyTitle = (id: string) => competencyTitles.get(id) ?? id;

export const lessonTitle = (slug: string) => (Object.hasOwn(learningModules, slug) ? learningModules[slug].lesson.title : slug);

const humanize = (id: string) => id.replace(/[_-]+/g, " ");

export const expeditionTitle = (slug: string) => expeditionLinks.find((link) => link.slug === slug)?.title ?? slug;

/** One evidence item, in words: "Circuit Breaker Recovery: quiz question “What does an open breaker do?”". */
export function itemLabel(match: EvidenceMatch, item: string): string {
  const parsed = parseItem(match, item);
  if (!parsed) return item;
  const lesson = lessonTitle(parsed.slug);
  switch (match) {
    case "lesson-completed":
      return lesson;
    case "quiz-passed":
      return `${lesson}: quiz`;
    case "challenge-accepted":
      return `${lesson}: challenge`;
    case "lab-run-all-goals":
    case "controlled-comparison":
      return `${lesson}: lab`;
    case "lab-assertions-held": {
      const lab = Object.hasOwn(labsByLesson, parsed.slug) ? labsByLesson[parsed.slug] : undefined;
      const assertion = lab?.assertions.find((each) => each.id === parsed.id);
      return `${lesson}: lab check “${assertion?.description ?? humanize(parsed.id!)}”`;
    }
    case "item-correct": {
      const id = parsed.id!;
      if (parsed.kind === "quiz") {
        const question = learningModules[parsed.slug]?.quiz?.questions.find((each) => each.id === id);
        return `${lesson}: quiz question “${question?.prompt ?? humanize(id)}”`;
      }
      if (parsed.kind === "goal") {
        const lab = Object.hasOwn(labsByLesson, parsed.slug) ? labsByLesson[parsed.slug] : undefined;
        const goal = lab?.goals.find((each) => each.id === id);
        return `${lesson}: lab goal “${goal?.description ?? humanize(id)}”`;
      }
      if (parsed.kind === "expedition") {
        return `${expeditionTitle(parsed.slug)}: test “${humanize(id)}”`;
      }
      return `${lesson}: challenge test “${humanize(id)}”`;
    }
  }
}

/** An activity key (`slug/quiz`, `slug/lab`, …) in words. */
export function activityLabel(activity: string): string {
  const [slug, kind] = activity.split("/");
  const names: Record<string, string> = { quiz: "quiz", challenge: "challenge", lab: "lab", lesson: "lesson", expedition: "expedition" };
  return kind === "expedition" ? expeditionTitle(slug) : `${lessonTitle(slug)}: ${names[kind] ?? kind}`;
}

const MATCH_TEXT: Readonly<Record<EvidenceMatch, string>> = {
  "lesson-completed": "Complete",
  "item-correct": "Answer correctly or pass",
  "lab-run-all-goals": "Meet every goal in one completed run of",
  "challenge-accepted": "Have the runner accept your solution to",
  "lab-assertions-held": "Hold, in a completed lab run,",
  "quiz-passed": "Pass",
  "controlled-comparison":
    "Show a before-and-after comparison (a run that missed a goal, then one with changed settings that met them all, same scenario and seed) in",
};

/** What a rule asks for, in one sentence. */
export function ruleText(evaluation: Evaluation, rule: { match?: EvidenceMatch; items?: readonly string[]; distinct?: string } = {}): string {
  const { counted = 0, required = 0 } = evaluation;
  switch (evaluation.type) {
    case "evidence": {
      const unit = rule.distinct === "activity" ? (required === 1 ? "activity" : "different activities") : required === 1 ? "item" : "items";
      const lead = rule.match ? MATCH_TEXT[rule.match] : "Show";
      const total = rule.items?.length ?? 0;
      return total === 1 ? `${lead}: ${counted} of ${required} shown.` : `${lead} at least ${required} ${unit} of ${total} listed: ${counted} shown.`;
    }
    case "competency": {
      const { id, held, required: level } = evaluation.competency!;
      return `${competencyTitle(id)} at ${LEVEL_LABELS[level]} or above (now: ${levelLabel(held)}).`;
    }
    case "unavailable":
      return `No current content can show this yet: ${evaluation.detail ?? ""}`.trim();
    case "all":
      return `All of these (${counted} of ${required} met).`;
    case "any":
      return `Any one of these (${counted} met).`;
    case "at-least":
      return `At least ${required} of these (${counted} met).`;
  }
}

/** Words for a failed write, shared by reflections and deletion. */
export const COMMIT_FAILURES: Readonly<Record<CommitFailure, string>> = {
  stale: "Your passport changed in another tab. It has been reloaded: try again.",
  "read-only": "The passport's records are being left untouched in this browser, so nothing can be changed.",
  quota: "This browser's storage is full, so nothing was changed.",
  budget: "That would take the passport past its storage budget, so nothing was changed.",
  invalid: "That couldn't be saved as it is, so nothing was changed.",
};
