
import type { Lesson } from "../../schemas/lesson";

type LessonHeaderProps = {
  lesson: Lesson;
};

export function LessonHeader({ lesson }: LessonHeaderProps) {
  return (
    <header className="space-y-5">
      <div className="flex flex-wrap gap-2 font-mono text-meta">
        <span className="rounded-full border border-ff-border bg-ff-surface px-3 py-1">
          {lesson.category.replaceAll("-", " ")}
        </span>
        <span className="rounded-full border border-ff-border bg-ff-surface px-3 py-1 capitalize">
          {lesson.difficulty}
        </span>
        <span className="rounded-full border border-ff-border bg-ff-surface px-3 py-1">
          {lesson.estimatedMinutes} min
        </span>
      </div>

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

        <ul className="mt-3 list-inside list-disc space-y-2">
          {lesson.learningObjectives.map((objective) => (
            <li key={objective}>{objective}</li>
          ))}
        </ul>
      </section>

      {lesson.prerequisites.length > 0 && (
        <section aria-label="Prerequisites">
          <h2 className="font-semibold">Before you begin</h2>
          <ul className="mt-2 list-inside list-disc">
            {lesson.prerequisites.map((id) => (
              <li key={id}>{id}</li>
            ))}
          </ul>
        </section>
      )}
    </header>
  );
}

