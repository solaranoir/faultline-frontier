import { getLessonPath, type LearningModule } from "../../content/registry";
import type { LessonCompletion } from "../../progress/progress-schema";
import { buildLessonActivities, type LessonActivity } from "../lessons/lesson-activities";

export type WorkspaceTabKind = "manual" | LessonActivity["kind"];

export type WorkspaceTab = {
  kind: WorkspaceTabKind;
  label: string;
  path: string;
  complete: boolean;
};

/**
 * The lesson's tabs (7.3, #86): the Field Manual, then only the activities the
 * lesson has, in the recommended order. The order is a recommendation, never a
 * lock. The activity names are the app's own (owner decision on #86), not the
 * freeze's.
 */
export function workspaceTabs(module: LearningModule, completion?: LessonCompletion): WorkspaceTab[] {
  return [
    {
      kind: "manual",
      label: "Field Manual",
      path: getLessonPath(module.lesson.slug),
      complete: Boolean(completion?.lessonComplete),
    },
    ...buildLessonActivities(module, completion).map(({ kind, label, path, complete }) => ({
      kind,
      label,
      path,
      complete,
    })),
  ];
}
