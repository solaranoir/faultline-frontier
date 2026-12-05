
import {
  getBestChallengeScore,
  getBestScore,
  getLessonCompletion,
} from "../../progress/progress-schema";
import { useProgress } from "../../progress/ProgressProvider";
import { Icon } from "../ui/Icon";

/** A milestone with its status as an icon and as text for screen readers. */
function Milestone({ done, children }: { done: boolean; children: string }) {
  return (
    <li className="flex items-center gap-2">
      {done ? (
        <Icon name="check" className="text-ff-success" />
      ) : (
        <span
          aria-hidden="true"
          className="inline-block size-[0.875em] shrink-0 rounded-full border-2 border-ff-muted"
        />
      )}
      <span className="sr-only">{done ? "Done: " : "Not yet: "}</span>
      <span>{children}</span>
    </li>
  );
}

type Props = {
  slug: string;
  hasSimulation: boolean;
  hasQuiz: boolean;
  hasChallenge?: boolean;
};

export function LessonProgress({
  slug,
  hasSimulation,
  hasQuiz,
  hasChallenge = false,
}: Props) {
  const { getLessonProgress, completeLesson } = useProgress();
  const progress = getLessonProgress(slug);

  const {
    lessonComplete,
    simulationComplete,
    quizPassed,
    challengePassed,
    completed,
    total,
    percentage,
  } = getLessonCompletion(progress, {
    hasSimulation,
    hasQuiz,
    hasChallenge,
  });

  const bestScore = getBestScore(progress);
  const bestChallengeScore = getBestChallengeScore(progress);

  return (
    <section
      aria-label="Lesson progress"
      className="space-y-4 rounded-panel border border-ff-border bg-ff-surface p-5"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-section font-bold text-ff-heading">Marshal's Log</h2>
        <span className="font-mono font-medium tabular-nums">
          {percentage}%
        </span>
      </div>

      <progress
        aria-label="Lesson completion"
        value={completed}
        max={total}
        className="w-full"
      />

      <ul className="space-y-2">
        <Milestone done={lessonComplete}>Lesson completed</Milestone>

        {hasSimulation && (
          <Milestone done={simulationComplete}>Simulation completed</Milestone>
        )}

        {hasQuiz && (
          <Milestone done={quizPassed}>Knowledge Check passed</Milestone>
        )}

        {hasChallenge && (
          <Milestone done={challengePassed}>Challenge passed</Milestone>
        )}
      </ul>

      {hasQuiz && (
        <p className="text-caption text-ff-muted">
          Best quiz score:{" "}
          {bestScore === null ? "Not attempted" : `${bestScore}%`}
        </p>
      )}

      {hasChallenge && (
        <p className="text-caption text-ff-muted">
          Best challenge score:{" "}
          {bestChallengeScore === null
            ? "Not attempted"
            : `${bestChallengeScore}%`}
        </p>
      )}

      <button
        type="button"
        disabled={lessonComplete}
        onClick={() => completeLesson(slug)}
        className="min-h-11 rounded-control border border-ff-accent bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground enabled:hover:shadow-[inset_0_0_0_2px_currentColor] disabled:cursor-not-allowed disabled:opacity-55"
      >
        {lessonComplete
          ? "Lesson completed"
          : "Mark lesson complete"}
      </button>
    </section>
  );
}

