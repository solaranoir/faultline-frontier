import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Lesson } from "../../schemas/lesson";
import { LessonHeader } from "./LessonHeader";
import { LessonContent } from "./LessonContent";
import {
  LessonActivities,
  type AvailableActivities,
} from "./LessonActivities";

export type LessonViewerProps = {
  lesson: Lesson;
  availableActivities?: AvailableActivities;
  progress?: ReactNode;
  footer?: ReactNode;
};

export function LessonViewer({
  lesson,
  availableActivities,
  progress,
  footer,
}: LessonViewerProps) {
  return (
    <main className="min-h-screen bg-frontier-bg px-4 py-10 text-frontier-text sm:px-8">
      <article className="mx-auto max-w-3xl space-y-10">
        <nav aria-label="Breadcrumb">
          <Link
            to="/"
            className="text-sm font-semibold tracking-widest text-frontier-teal hover:underline"
          >
            FAULTLINE FRONTIER / ALL LESSONS
          </Link>
        </nav>

        <LessonHeader lesson={lesson} />

        <div className="border-t border-white/10 pt-8">
          <LessonContent blocks={lesson.content} />
        </div>

        {progress && (
          <div className="border-t border-white/10 pt-8">
            {progress}
          </div>
        )}

        <div className="border-t border-white/10 pt-8">
          <LessonActivities
             lesson={lesson}
             availableActivities={availableActivities}
          />
        </div>

        {footer && (
          <div className="border-t border-white/10 pt-8">
            {footer}
          </div>
        )}
      </article>
    </main>
  );
}

