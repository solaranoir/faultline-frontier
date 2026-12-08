import { getLessonPath, getModuleActivities, type LearningModule } from "../../content/registry";
import type { LessonCompletion } from "../../progress/progress-schema";
import { workspaceTabs } from "../workspace/workspace-tabs";

export type Requirement = {
  kind: "manual" | "simulation" | "quiz" | "challenge";
  /** What the learner has to do, named as the activity tabs name it. */
  label: string;
  path: string;
  done: boolean;
};

const VERB: Record<Requirement["kind"], string> = {
  manual: "marked complete",
  simulation: "completed",
  quiz: "passed",
  challenge: "challenge passed",
};

/**
 * The lesson's real completion requirements (#99), in the recommended order
 * (Field Manual, The Failure Range, Knowledge Check, The Proving Grounds).
 * Exactly the milestones getLessonCompletion counts: an optional warm-up
 * challenge is offered on the page but is not a requirement.
 */
export function debriefRequirements(module: LearningModule, completion: LessonCompletion): Requirement[] {
  const counted = getModuleActivities(module);
  const done: Record<Requirement["kind"], boolean> = {
    manual: completion.lessonComplete,
    simulation: completion.simulationComplete,
    quiz: completion.quizPassed,
    challenge: completion.challengePassed,
  };
  const included: Record<Requirement["kind"], boolean> = {
    manual: true,
    simulation: counted.hasSimulation,
    quiz: counted.hasQuiz,
    challenge: Boolean(counted.hasChallenge),
  };
  return workspaceTabs(module, completion)
    .filter((tab): tab is typeof tab & { kind: Requirement["kind"] } => tab.kind in included && included[tab.kind as Requirement["kind"]])
    .map((tab) => ({
      kind: tab.kind,
      label: `${tab.label} ${VERB[tab.kind]}`,
      path: tab.kind === "manual" ? getLessonPath(module.lesson.slug) : tab.path,
      done: done[tab.kind],
    }));
}

/** Cleared only when the existing completion rules say every counted milestone is done. */
export const isCleared = (completion: LessonCompletion) => completion.total > 0 && completion.completed === completion.total;
