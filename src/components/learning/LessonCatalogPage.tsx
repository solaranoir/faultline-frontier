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

export function LessonCatalogPage() {
  const { getLessonProgress, progress } = useProgress();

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
    <main className="min-h-screen bg-frontier-bg px-4 py-10 text-frontier-text sm:px-8">
      <div className="mx-auto max-w-4xl space-y-10">
        <header className="space-y-4">
          <p className="text-sm font-semibold uppercase tracking-widest text-frontier-teal">
            Noir Forge // Field Training
          </p>
          <h1 className="text-4xl font-bold text-frontier-amber sm:text-5xl">
            Faultline Frontier
          </h1>
          <p className="max-w-2xl text-lg text-frontier-text/80">
            The Outlaw Backend Academy. Hands-on lessons about keeping
            Python services alive when the frontier gets rough.
          </p>

          <div className="space-y-2">
            <progress
              aria-label="Trail completion"
              value={finished}
              max={entries.length}
              className="h-2 w-full accent-amber-400"
            />
            <p className="text-sm text-frontier-text/70">
              {finished} of {entries.length} lessons fully cleared
            </p>
          </div>

          <nav aria-label="Main">
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li>
                <Link
                  to="/bounties"
                  className="inline-flex min-h-11 items-center text-frontier-teal underline hover:text-frontier-amber"
                >
                  Bounty Board
                </Link>
              </li>
              <li>
                <Link
                  to="/log"
                  className="inline-flex min-h-11 items-center text-frontier-teal underline hover:text-frontier-amber"
                >
                  Marshal's Log
                </Link>
              </li>
              <li>
                <Link
                  to="/reference"
                  className="inline-flex min-h-11 items-center text-frontier-teal underline hover:text-frontier-amber"
                >
                  Field Reference: patterns, snippets and testing tips
                </Link>
              </li>
            </ul>
          </nav>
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
            className="text-2xl font-bold"
          >
            The learning trail
          </h2>

          <ol className="grid gap-4 sm:grid-cols-2">
            {entries.map(({ module, completion }, index) => {
              const { lesson } = module;

              return (
                <li
                  key={lesson.slug}
                  className="flex flex-col rounded-xl border border-white/10 bg-frontier-panel p-5"
                >
                  <div className="flex items-start justify-between gap-3 text-xs uppercase tracking-wider text-frontier-teal">
                    <span>
                      {String(index + 1).padStart(2, "0")} ·{" "}
                      {lesson.category.replaceAll("-", " ")}
                    </span>
                    <span>{lesson.estimatedMinutes} min</span>
                  </div>

                  <h3 className="mt-2 text-lg font-semibold">
                    <Link
                      to={getLessonPath(lesson.slug)}
                      className="hover:text-frontier-amber hover:underline"
                    >
                      {lesson.title}
                    </Link>
                  </h3>

                  <p className="mt-2 flex-1 text-sm text-frontier-text/75">
                    {lesson.summary}
                  </p>

                  <div className="mt-4 flex items-center gap-3">
                    <progress
                      aria-label={`${lesson.title} completion`}
                      value={completion.completed}
                      max={completion.total}
                      className="h-1.5 flex-1 accent-amber-400"
                    />
                    <span className="text-sm font-semibold text-frontier-amber">
                      {completion.percentage === 100
                        ? "✓ Cleared"
                        : `${completion.percentage}%`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </main>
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
