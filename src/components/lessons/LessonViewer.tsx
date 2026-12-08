import type { ReactNode } from "react";
import type { Lesson } from "../../schemas/lesson";
import { LessonIntro } from "./LessonIntro";
import { LessonContent } from "./LessonContent";
import { LessonActivities } from "./LessonActivities";
import type { LessonActivity } from "./lesson-activities";

export type LessonViewerProps = {
  lesson: Lesson;
  /** Section anchors by block index, for the Field Index. */
  anchors?: ReadonlyMap<number, string>;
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
  anchors,
  activities = [],
  progress,
  footer,
}: LessonViewerProps) {
  return (
    <article aria-label={lesson.title} className="space-y-10">
      <LessonIntro lesson={lesson} />

      <div className="border-t border-ff-border pt-8">
        <LessonContent blocks={lesson.content} anchors={anchors} />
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
