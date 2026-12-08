import { Link } from "react-router-dom";

import { getLessonPath, getModuleActivities, getNextModule, type LearningModule } from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { getBestChallengeScore, getBestScore, getLessonCompletion } from "../../progress/progress-schema";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Panel } from "../ui/Panel";
import { ProgressBar } from "../ui/ProgressBar";
import { debriefRequirements, isCleared } from "./debrief";

const ACTION =
  "inline-flex min-h-11 items-center gap-2 rounded-control border border-ff-accent bg-ff-accent px-5 py-2.5 font-semibold text-ff-accent-foreground hover:shadow-[inset_0_0_0_2px_currentColor]";

/**
 * The mission debrief (#99), in place of the Mission Manifest panel. It reads
 * the existing completion selector and never writes progress except through
 * the explicit "Mark lesson complete" button: opening, scrolling or reading
 * the lesson changes nothing. "Mission Cleared" appears only when every
 * counted requirement is met. No badges (those are 7.6).
 */
export function MissionDebrief({ module }: { module: LearningModule }) {
  const { getLessonProgress, completeLesson } = useProgress();
  const slug = module.lesson.slug;
  const progress = getLessonProgress(slug);
  const has = getModuleActivities(module);
  const completion = getLessonCompletion(progress, has);
  const requirements = debriefRequirements(module, completion);
  const cleared = isCleared(completion);
  const next = getNextModule(slug);
  const bestScore = getBestScore(progress);
  const bestChallengeScore = getBestChallengeScore(progress);

  return (
    <Panel as="section" aria-label="Lesson progress" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-section font-bold text-ff-heading">
          {cleared ? "Mission Cleared" : "Mission Manifest"}
        </h2>
        <span className="font-mono font-medium tabular-nums">{completion.percentage}%</span>
      </div>

      <ProgressBar
        label="Lesson completion"
        hideLabel
        value={completion.completed}
        max={completion.total}
        valueText={`${completion.completed} of ${completion.total} milestones`}
      />

      <p className="text-caption text-ff-muted">Recommended order. You can take them in any order.</p>
      <ol aria-label="Requirements" className="space-y-2">
        {requirements.map((requirement) => (
          <li key={requirement.kind} className="flex items-center gap-2">
            {requirement.done ? (
              <Icon name="check" className="text-ff-success" />
            ) : (
              <span aria-hidden="true" className="inline-block size-[0.875em] shrink-0 rounded-full border-2 border-ff-muted" />
            )}
            <span className="sr-only">{requirement.done ? "Done: " : "Not yet: "}</span>
            {requirement.kind === "manual" ? (
              <span>{requirement.label}</span>
            ) : (
              <Link to={requirement.path} className="text-ff-accent underline hover:decoration-2">
                {requirement.label}
              </Link>
            )}
          </li>
        ))}
      </ol>

      {has.hasQuiz && (
        <p className="text-caption text-ff-muted">
          Best quiz score: {bestScore === null ? "Not attempted" : `${bestScore}%`}
        </p>
      )}
      {has.hasChallenge && (
        <p className="text-caption text-ff-muted">
          Best challenge score: {bestChallengeScore === null ? "Not attempted" : `${bestChallengeScore}%`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={completion.lessonComplete}
          icon={completion.lessonComplete ? "check" : undefined}
          onClick={() => completeLesson(slug)}
        >
          {completion.lessonComplete ? "Lesson completed" : "Mark lesson complete"}
        </Button>
        {cleared &&
          (next ? (
            <Link to={getLessonPath(next.lesson.slug)} className={ACTION}>
              Continue to next mission <Icon name="arrow" />
            </Link>
          ) : (
            <Link to="/" className={ACTION}>
              Back to the Trail <Icon name="arrow" />
            </Link>
          ))}
      </div>
    </Panel>
  );
}
