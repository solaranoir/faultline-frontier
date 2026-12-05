import type { ReactNode } from "react";
import type { Lesson } from "../../schemas/lesson";
import { LessonHeader } from "./LessonHeader";
import { LessonContent } from "./LessonContent";
import { ActivityStrip, LessonActivities } from "./LessonActivities";
import type { LessonActivity } from "./lesson-activities";
import { PageMain } from "../ui/layout";
import { Breadcrumb } from "../ui/Breadcrumb";

export type LessonViewerProps = {
  lesson: Lesson;
  activities?: LessonActivity[];
  progress?: ReactNode;
  footer?: ReactNode;
};

export function LessonViewer({
  lesson,
  activities = [],
  progress,
  footer,
}: LessonViewerProps) {
  return (
    <PageMain width="reading">
      <article className="space-y-10">
        <Breadcrumb items={[{ label: "All lessons", to: "/" }, { label: lesson.title }]} />

        <LessonHeader lesson={lesson} />

        <ActivityStrip activities={activities} />

        <div className="border-t border-ff-border pt-8">
          <LessonContent blocks={lesson.content} />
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
    </PageMain>
  );
}

