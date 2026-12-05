
import type { Lesson } from "../../schemas/lesson";
import { Chip, ChipList } from "../ui/Chip";
import { ItemList } from "../ui/lists";

type LessonHeaderProps = {
  lesson: Lesson;
};

export function LessonHeader({ lesson }: LessonHeaderProps) {
  return (
    <header className="space-y-5">
      <ChipList label="Lesson details">
        {[
          <Chip key="category" srLabel="Category:">
            {lesson.category.replaceAll("-", " ")}
          </Chip>,
          <Chip key="difficulty" srLabel="Difficulty:" className="capitalize">
            {lesson.difficulty}
          </Chip>,
          <Chip key="duration" icon="clock" srLabel="Duration:">
            {lesson.estimatedMinutes} min
          </Chip>,
        ]}
      </ChipList>

      <div>
        <h1 className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]">
          {lesson.title}
        </h1>
        <p className="mt-3 max-w-reading text-body text-ff-muted">
          {lesson.summary}
        </p>
      </div>

      <section
        aria-labelledby="objectives-heading"
        className="rounded-panel border border-ff-border bg-ff-surface p-5"
      >
        <h2
          id="objectives-heading"
          className="text-card font-semibold"
        >
          Learning objectives
        </h2>

        <ItemList items={lesson.learningObjectives} className="mt-3" />
      </section>

      {lesson.prerequisites.length > 0 && (
        <section aria-label="Prerequisites">
          <h2 className="font-semibold">Before you begin</h2>
          <ItemList items={lesson.prerequisites} className="mt-2" />
        </section>
      )}
    </header>
  );
}

