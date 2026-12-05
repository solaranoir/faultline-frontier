import { Link } from "react-router-dom";

import {
  getLessonPath,
  getModuleActivities,
  learningPath,
} from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import { getLessonCompletion } from "../../progress/progress-schema";
import { Icon } from "../ui/Icon";
import { useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";

export function LessonCatalogPage() {
  const { getLessonProgress } = useProgress();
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
