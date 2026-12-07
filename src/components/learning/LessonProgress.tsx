
import {
  getBestChallengeScore,
  getBestScore,
  getLessonCompletion,
} from "../../progress/progress-schema";
import { useProgress } from "../../progress/ProgressProvider";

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
      className="space-y-4 rounded-xl border border-slate-700 bg-slate-800 p-5 text-slate-100"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Mission Manifest</h2>
        <span className="font-semibold text-amber-400">
          {percentage}%
        </span>
      </div>

      <progress
        aria-label="Lesson completion"
        value={completed}
        max={total}
        className="w-full"
      />

      <ul className="space-y-2 text-sm">
        <li>
          {lessonComplete ? "✓" : "○"} Lesson completed
        </li>

        {hasSimulation && (
          <li>
            {simulationComplete ? "✓" : "○"} Simulation completed
          </li>
        )}

        {hasQuiz && (
          <li>
            {quizPassed ? "✓" : "○"} Knowledge Check passed
          </li>
        )}

        {hasChallenge && (
          <li>
            {challengePassed ? "✓" : "○"} Challenge passed
          </li>
        )}
      </ul>

      {hasQuiz && (
        <p className="text-sm text-slate-300">
          Best quiz score:{" "}
          {bestScore === null ? "Not attempted" : `${bestScore}%`}
        </p>
      )}

      {hasChallenge && (
        <p className="text-sm text-slate-300">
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
        className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
      >
        {lessonComplete
          ? "Lesson completed"
          : "Mark lesson complete"}
      </button>
    </section>
  );
}

