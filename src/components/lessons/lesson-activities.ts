import { getLab } from "../../content/labs";
import { getLessonPath, type LearningModule } from "../../content/registry";
import type { LessonCompletion } from "../../progress/progress-schema";

export type LessonActivity = {
  kind: "simulation" | "lab" | "quiz" | "challenge";
  /** The activity type's name, e.g. "The Failure Range". */
  label: string;
  /** The module's own title for this activity. */
  title: string;
  detail: string;
  path: string;
  complete: boolean;
};

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** The module's activities in trail order: simulation, lab, quiz, challenge. */
export function buildLessonActivities(
  module: LearningModule,
  completion?: Pick<LessonCompletion, "simulationComplete" | "quizPassed" | "challengePassed">
): LessonActivity[] {
  const base = getLessonPath(module.lesson.slug);
  const activities: LessonActivity[] = [];

  if (module.simulation) {
    activities.push({
      kind: "simulation",
      label: "The Failure Range",
      title: module.simulation.title,
      detail: `Simulation · ${plural(module.simulation.steps.length, "step")}`,
      path: `${base}/simulation`,
      complete: Boolean(completion?.simulationComplete),
    });
  }

  const lab = getLab(module.lesson.slug);
  if (lab) {
    // Lab status is kept apart from lesson completion (7.4 contract).
    activities.push({
      kind: "lab",
      label: "Fault Injection Lab",
      title: lab.title,
      detail: `Interactive · ${lab.goals.length} goals`,
      path: `${base}/lab`,
      complete: false,
    });
  }

  if (module.quiz) {
    activities.push({
      kind: "quiz",
      label: "Knowledge Check",
      title: module.quiz.title,
      detail: `Quiz · ${plural(module.quiz.questions.length, "question")}`,
      path: `${base}/quiz`,
      complete: Boolean(completion?.quizPassed),
    });
  }

  if (module.challenge) {
    const difficulty = module.challenge.difficulty;
    activities.push({
      kind: "challenge",
      label: "The Proving Grounds",
      title: module.challenge.title,
      detail: module.challenge.optional
        ? "Optional warm-up · Not counted toward lesson progress"
        : `Graded challenge · ${difficulty[0].toUpperCase()}${difficulty.slice(1)}`,
      path: `${base}/challenge`,
      complete: Boolean(completion?.challengePassed),
    });
  }

  return activities;
}

/** Where to go after finishing one activity: the next activity, or null. */
export function nextActivityAfter(
  module: LearningModule,
  kind: LessonActivity["kind"]
): LessonActivity | null {
  const activities = buildLessonActivities(module);
  const index = activities.findIndex((activity) => activity.kind === kind);
  return index === -1 ? null : activities[index + 1] ?? null;
}
