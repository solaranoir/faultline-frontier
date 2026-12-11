import { Link } from "react-router-dom";

import { getLessonPath } from "../../content/registry";
import { categoryLabel } from "../../home/catalog-filters";
import type { LessonCompletion } from "../../progress/progress-schema";
import type { Lesson } from "../../schemas/lesson";
import { LessonArtwork } from "./LessonArtwork";
import { MissionStatus } from "./MissionStatus";

type LessonCardProps = {
  lesson: Lesson;
  /** Position in the full registry, from 1. It never changes when filters hide lessons. */
  trailNumber: number;
  completion: LessonCompletion;
};

/**
 * One lesson on the trail (#76): portrait art, trail number and category,
 * duration, the full title as the card's only link, summary, and status.
 * Titles wrap and are never truncated. Below 350px the art stacks above the
 * text.
 */
export function LessonCard({ lesson, trailNumber, completion }: LessonCardProps) {
  return (
    <article className="flex h-full min-w-0 flex-col gap-4 rounded-panel border border-ff-border bg-ff-surface p-4 min-[350px]:flex-row">
      <LessonArtwork
        slug={lesson.slug}
        category={lesson.category}
        className="w-[88px] sm:w-[112px] md:w-[120px] xl:w-[160px]"
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 font-mono text-meta uppercase text-ff-muted">
          <span>
            {String(trailNumber).padStart(2, "0")} · {categoryLabel(lesson.category)}
          </span>
          <span>{lesson.estimatedMinutes} min</span>
        </div>

        <h3 className="mt-2 text-card font-semibold [overflow-wrap:anywhere]">
          <Link to={getLessonPath(lesson.slug)} className="hover:text-ff-accent hover:underline">
            {lesson.title}
          </Link>
        </h3>

        <p className="mt-2 flex-1 text-caption text-ff-muted">{lesson.summary}</p>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <progress
            aria-label={`${lesson.title} completion`}
            value={completion.completed}
            max={completion.total}
            className="min-w-24 flex-1"
          />
          <MissionStatus completion={completion} />
        </div>
      </div>
    </article>
  );
}
