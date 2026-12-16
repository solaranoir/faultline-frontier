import type { EvidenceRecord, Integrity, Origin, SourceKind, Verification } from "../../passport/evidence";
import { expeditionTitle, lessonTitle } from "./labels";

/**
 * Evidence in words (7.6, issue 119): the archive, the inspector, the
 * exports and the prints all describe a record the same way. Provenance is
 * always stated in text.
 */

export const SOURCE_KIND_LABELS: Readonly<Record<SourceKind, string>> = {
  lesson: "Lesson",
  simulation: "Simulation",
  quiz: "Quiz attempt",
  challenge: "Challenge attempt",
  "lab-run": "Lab run",
  "lab-comparison": "Lab comparison",
  "expedition-run": "Expedition run",
  reflection: "Reflection",
};

export const ORIGIN_LABELS: Readonly<Record<Origin, string>> = {
  native: "Recorded in this browser",
  imported: "Imported: not verified here",
  reflection: "Your reflection",
};

export const VERIFICATION_LABELS: Readonly<Record<Verification, string>> = {
  "recorded-completion": "A recorded completion",
  "automated-assessment": "Graded automatically",
  "experiment-replay": "A lab run's record",
  "self-report": "Self-reported",
};

export const INTEGRITY_LABELS: Readonly<Record<Integrity, string>> = {
  validated: "Matches current content",
  unverified: "Not verified",
  invalidated: "Ruled out",
  unavailable: "Its source no longer exists",
};

/** The lesson, expedition or reflection a record belongs to. */
export function evidenceTitle(record: EvidenceRecord): string {
  switch (record.source.kind) {
    case "expedition-run":
      return expeditionTitle(record.source.id);
    case "reflection":
      return "Reflection";
    default:
      return lessonTitle(record.source.id);
  }
}

const TERMINATION = { completed: "Run completed", "budget-exhausted": "Stopped at its event budget", error: "Ended with an error" } as const;

/** What a record shows, in a short phrase. */
export function outcomeSummary(record: EvidenceRecord): string {
  const outcome = record.outcome;
  switch (outcome.kind) {
    case "completion":
      return "Completed";
    case "assessment": {
      const parts = [outcome.passed ? "Passed" : "Not passed"];
      if (outcome.score !== undefined) parts.push(`score ${outcome.score}%`);
      if (outcome.stage) parts.push(`stage ${outcome.stage}`);
      return parts.join(", ");
    }
    case "experiment": {
      const goals = Object.values(outcome.goals);
      const met = goals.filter((goal) => goal === "met").length;
      return goals.length > 0 ? `${TERMINATION[outcome.termination]}, ${met} of ${goals.length} goals met` : TERMINATION[outcome.termination];
    }
    case "comparison":
      return "A before-and-after comparison";
    case "reflection":
      return outcome.text.length > 80 ? `${outcome.text.slice(0, 79).trimEnd()}…` : outcome.text;
  }
}

/** Everything a search matches against, lower-cased. */
export function searchText(record: EvidenceRecord): string {
  const extra = record.outcome.kind === "reflection" ? record.outcome.text : "";
  return [evidenceTitle(record), SOURCE_KIND_LABELS[record.source.kind], ORIGIN_LABELS[record.origin], outcomeSummary(record), record.id, extra]
    .join(" ")
    .toLowerCase();
}

/** Every whitespace-separated term must appear. */
export function matchesSearch(record: EvidenceRecord, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = searchText(record);
  return terms.every((term) => text.includes(term));
}
