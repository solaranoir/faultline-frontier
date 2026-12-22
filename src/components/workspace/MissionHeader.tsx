import type { LessonCompletion } from "../../progress/progress-schema";
import type { LessonSummary } from "../../content/module-types";
import { categoryLabel } from "../../home/catalog-filters";
import { LessonArtwork } from "../home/LessonArtwork";
import { MissionStatus } from "../home/MissionStatus";
import { Chip, ChipList } from "../ui/Chip";

type MissionHeaderProps = {
  lesson: LessonSummary;
  completion: LessonCompletion;
  /** The Field Manual names the page after the lesson; activity pages have their own h1. */
  titleIsHeading: boolean;
};

/**
 * The compact mission header (#86): the 7.2 card art through its fallback
 * chain (decorative), the lesson's details, its title and its progress from
 * the existing completion selector. Showing it records nothing.
 */
export function MissionHeader({ lesson, completion, titleIsHeading }: MissionHeaderProps) {
  const Title = titleIsHeading ? "h1" : "p";
  return (
    <header className="flex min-w-0 gap-4 rounded-panel border border-ff-border bg-ff-surface p-4">
      <LessonArtwork slug={lesson.slug} category={lesson.category} className="w-14 self-start sm:w-20" />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
        <ChipList label="Lesson details">
          {[
            <Chip key="category" srLabel="Category:">
              {categoryLabel(lesson.category)}
            </Chip>,
            <Chip key="difficulty" srLabel="Difficulty:" className="capitalize">
              {lesson.difficulty}
            </Chip>,
            <Chip key="duration" icon="clock" srLabel="Duration:">
              {lesson.estimatedMinutes} min
            </Chip>,
          ]}
        </ChipList>
        <Title
          className={`font-display font-bold text-ff-heading [overflow-wrap:anywhere] ${
            titleIsHeading ? "text-lesson-title" : "text-card"
          }`}
        >
          {lesson.title}
        </Title>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <progress
            aria-label={`${lesson.title} completion`}
            value={completion.completed}
            max={completion.total}
            className="w-40 max-w-full"
          />
          <MissionStatus completion={completion} />
        </div>
      </div>
    </header>
  );
}
