import { Link } from "react-router-dom";

import { expeditionLinks, getExpeditionPath } from "../../content/expeditions/catalog";

import {
  getLessonPath,
  getModuleActivities,
  learningPath,
} from "../../content/registry";
import { expeditionStages, passedStages } from "../../progress/expedition-progress";
import { useProgress } from "../../progress/ProgressProvider";
import { BountyTeaser } from "../bounties/BountyTeaser";
import { getLessonCompletion } from "../../progress/progress-schema";
import { Icon } from "../ui/Icon";
import { useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";

export function LessonCatalogPage() {
  const { getLessonProgress, progress } = useProgress();
  useDocumentTitle();

  const entries = learningPath.map((module) => ({
    module,
    completion: getLessonCompletion(
      getLessonProgress(module.lesson.slug),
      getModuleActivities(module)
    ),
  }));

  const finished = entries.filter(
    ({ completion }) => completion.percentage === 100
  ).length;

  return (
    <PageMain width="standard">
      <div className="space-y-10">
        <header className="space-y-4">
          <p className="font-mono text-meta font-medium uppercase text-ff-accent">
            Noir Forge // Field Training
          </p>
          <h1 className="font-display text-hero font-extrabold text-ff-heading [overflow-wrap:anywhere]">
            Faultline Frontier
          </h1>
          <p className="max-w-reading text-body text-ff-muted">
            The Outlaw Backend Academy. Hands-on lessons about keeping
            Python services alive when the frontier gets rough.
          </p>

          <div className="space-y-2">
            <progress
              aria-label="Trail completion"
              value={finished}
              max={entries.length}
              className="w-full"
            />
            <p className="text-caption text-ff-muted">
              {finished} of {entries.length} lessons fully cleared
            </p>
          </div>

          <p>
            <Link
              to="/reference"
              className="text-ff-accent underline hover:decoration-2"
            >
              Field Reference: patterns, snippets and testing tips
            </Link>
          </p>
        </header>

        <BountyTeaser />

        <section aria-labelledby="expeditions-heading" className="space-y-4">
          <h2 id="expeditions-heading" className="text-2xl font-bold">
            Frontier Expeditions
          </h2>
          <p className="text-frontier-text/80">
            A multi-stage project that puts the trail's lessons to work: build a real service, then keep it correct
            under load and through failures.
          </p>
          <ul className="space-y-3">
            {expeditionLinks.map((link) => (
              <li key={link.id} className="rounded-xl border border-frontier-amber/50 bg-frontier-panel p-5">
                <h3 className="text-lg font-semibold">
                  <Link
                    to={getExpeditionPath(link)}
                    className="inline-flex min-h-11 items-center hover:text-frontier-amber hover:underline"
                  >
                    {link.title}
                  </Link>
                </h3>
                <p className="text-sm text-frontier-text/80">{link.summary}</p>
                <ExpeditionStatus passed={passedStages(progress, link.slug).length} total={expeditionStages(link.slug).length} />
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="trail-heading" className="space-y-4">
          <h2
            id="trail-heading"
            className="font-display text-section font-bold text-ff-heading"
          >
            The learning trail
          </h2>

          <ol className="grid gap-4 sm:grid-cols-2">
            {entries.map(({ module, completion }, index) => {
              const { lesson } = module;

              return (
                <li
                  key={lesson.slug}
                  className="flex min-w-0 flex-col rounded-panel border border-ff-border bg-ff-surface p-5"
                >
                  <div className="flex items-start justify-between gap-3 font-mono text-meta uppercase text-ff-muted">
                    <span>
                      {String(index + 1).padStart(2, "0")} ·{" "}
                      {lesson.category.replaceAll("-", " ")}
                    </span>
                    <span>{lesson.estimatedMinutes} min</span>
                  </div>

                  <h3 className="mt-2 text-card font-semibold [overflow-wrap:anywhere]">
                    <Link
                      to={getLessonPath(lesson.slug)}
                      className="hover:text-ff-accent hover:underline"
                    >
                      {lesson.title}
                    </Link>
                  </h3>

                  <p className="mt-2 flex-1 text-caption text-ff-muted">
                    {lesson.summary}
                  </p>

                  <div className="mt-4 flex items-center gap-3">
                    <progress
                      aria-label={`${lesson.title} completion`}
                      value={completion.completed}
                      max={completion.total}
                      className="flex-1"
                    />
                    <span className="inline-flex items-center gap-1 text-caption font-semibold text-ff-text">
                      {completion.percentage === 100 ? (
                        <>
                          <Icon name="check" />
                          Cleared
                        </>
                      ) : (
                        `${completion.percentage}%`
                      )}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </PageMain>
  );
}

/** Where the learner stands in an expedition: plain counts, no streaks or scores (7.6). */
function ExpeditionStatus({ passed, total }: { passed: number; total: number }) {
  if (total === 0 || passed === 0) return null;
  return (
    <p className="mt-2 text-sm font-semibold text-frontier-amber">
      {passed === total ? `All ${total} stages passed` : `${passed} of ${total} stages passed`}
    </p>
  );
}
