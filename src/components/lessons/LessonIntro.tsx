import type { Lesson } from "../../schemas/lesson";
import { ItemList } from "../ui/lists";

type LessonIntroProps = {
  lesson: Lesson;
};

/**
 * The opening of the Field Manual: summary, learning objectives and
 * prerequisites. The title and lesson details sit in the mission header (#86).
 */
export function LessonIntro({ lesson }: LessonIntroProps) {
  return (
    <div className="space-y-5">
      <p className="max-w-reading text-body text-ff-muted">{lesson.summary}</p>

      <section
        aria-labelledby="objectives-heading"
        className="rounded-panel border border-ff-border bg-ff-surface p-5"
      >
        <h2 id="objectives-heading" className="text-card font-semibold">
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
    </div>
  );
}
