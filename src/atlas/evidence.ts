import { workspaceTabs } from "../components/workspace/workspace-tabs";
import { learningModules } from "../content/registry";
import { getEvidence, labRunMeetsAllGoals } from "../progress/evidence";
import type { AtlasProgress } from "./selectors";

/**
 * The atlas's read-only evidence adapter (7.5, P5-07-10; contract
 * P5-01-06): the records the learner already has for a mission, as dated
 * facts. It derives nothing: no score, no mastery, no competency. 7.6's
 * Field Passport builds on the same records.
 */

export type MissionRecord = {
  /** What happened, named as the lesson's tabs name the activity. */
  label: string;
  /** ISO timestamp of the first time it happened. */
  at: string;
};

const earliest = (stamps: (string | undefined)[]) => stamps.filter((s): s is string => Boolean(s)).sort()[0];

/** A mission's records, oldest first; undefined when progress is unknown. */
export function missionRecords(lessonSlug: string, { progress, loadStatus }: AtlasProgress): MissionRecord[] | undefined {
  if (loadStatus !== "loaded") return undefined;
  const lesson = progress.lessons[lessonSlug];
  const module = Object.hasOwn(learningModules, lessonSlug) ? learningModules[lessonSlug] : undefined;
  if (!lesson || !module) return [];
  const name = new Map(workspaceTabs(module).map((tab) => [tab.kind, tab.label]));
  const records: MissionRecord[] = [];
  const push = (label: string, at: string | undefined) => {
    if (at) records.push({ label, at });
  };
  push(`${name.get("manual") ?? "Field Manual"} marked complete`, lesson.lessonCompletedAt);
  push(`${name.get("simulation") ?? "Simulation"} completed`, lesson.simulationCompletedAt);
  push(`${name.get("quiz") ?? "Quiz"} passed`, earliest(getEvidence(progress, "quiz", lessonSlug).map((e) => e.completedAt)));
  push(`${name.get("challenge") ?? "Challenge"} passed`, earliest(getEvidence(progress, "challenge", lessonSlug).map((e) => e.completedAt)));
  return records.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/** Runs of one lab: how many, and how many met every goal. Undefined when progress is unknown. */
export function labRecords(labId: string, lessonSlug: string, { progress, loadStatus }: AtlasProgress): { runs: number; allGoalsMet: number } | undefined {
  if (loadStatus !== "loaded") return undefined;
  const runs = (progress.lessons[lessonSlug]?.labRuns ?? []).filter((run) => run.labId === labId);
  return { runs: runs.length, allGoalsMet: runs.filter(labRunMeetsAllGoals).length };
}
