
import { getBestScore } from "../../progress/progress-schema";
import { useProgress } from "../../progress/ProgressProvider";

type Props = {
  slug: string;
  hasSimulation: boolean;
  hasQuiz: boolean;
};

export function LessonProgress({
  slug,
  hasSimulation,
  hasQuiz,
}: Props) {
  const { getLessonProgress, completeLesson } = useProgress();
  const progress = getLessonProgress(slug);

  const lessonComplete = Boolean(progress?.lessonCompletedAt);
  const simulationComplete = Boolean(
    progress?.simulationCompletedAt
  );
  const quizPassed = Boolean(
    progress?.quizAttempts.some((attempt) => attempt.passed)
  );

  const bestScore = getBestScore(progress);

  const milestones = [
    lessonComplete,
    ...(hasSimulation ? [simulationComplete] : []),
    ...(hasQuiz ? [quizPassed] : []),
  ];

  const completed = milestones.filter(Boolean).length;
  const percentage = Math.round(
    (completed / milestones.length) * 100
  );

  return (
    <section
      aria-label="Lesson progress"
      className="space-y-4 rounded-xl border border-slate-700 bg-slate-800 p-5 text-slate-100"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Marshal's Log</h2>
        <span className="font-semibold text-amber-400">
          {percentage}%
        </span>
      </div>

      <progress
        aria-label="Lesson completion"
        value={completed}
        max={milestones.length}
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
      </ul>

      {hasQuiz && (
        <p className="text-sm text-slate-300">
          Best quiz score:{" "}
          {bestScore === null ? "Not attempted" : `${bestScore}%`}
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

