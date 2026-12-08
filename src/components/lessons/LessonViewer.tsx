import type { ReactNode } from "react";
import type { Lesson } from "../../schemas/lesson";
import { LessonIntro } from "./LessonIntro";
import type { ResolvedPresentation } from "../../content/presentation";
import { ManualRenderer } from "../manual/ManualRenderer";
import { LessonActivities } from "./LessonActivities";
import type { LessonActivity } from "./lesson-activities";

export type LessonViewerProps = {
  lesson: Lesson;
  /** Section headings and diagram placements (#97); none by default. */
  presentation?: ResolvedPresentation;
  activities?: LessonActivity[];
  progress?: ReactNode;
  footer?: ReactNode;
};

/**
 * The Field Manual tab's body (#86): the lesson's introduction, its blocks in
 * their original order, progress, the activity cards and the footer. The
 * breadcrumb, title and activity tabs belong to the mission workspace.
 */
export function LessonViewer({
  lesson,
  presentation = { sections: [], diagramsAfter: new Map() },
  activities = [],
  progress,
  footer,
}: LessonViewerProps) {
  return (
    <article aria-label={lesson.title} className="space-y-10">
      <LessonIntro lesson={lesson} />

      <div className="border-t border-ff-border pt-8">
        <ManualRenderer blocks={lesson.content} presentation={presentation} />
      </div>

      {progress && (
        <div className="border-t border-ff-border pt-8">
          {progress}
        </div>
      )}

      {activities.length > 0 && (
        <div className="border-t border-ff-border pt-8">
          <LessonActivities activities={activities} />
        </div>
      )}

      {footer && (
        <div className="border-t border-ff-border pt-8">
          {footer}
        </div>
      )}
    </article>
  );
}
