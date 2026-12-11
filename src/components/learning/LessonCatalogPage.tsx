import { Link } from "react-router-dom";

import { expeditionLinks, getExpeditionPath } from "../../content/expeditions/catalog";

import { learningPath } from "../../content/registry";
import { isReturningLearner, missionState, trailEntries, trailProgress } from "../../home/selectors";
import { expeditionStages, passedStages } from "../../progress/expedition-progress";
import { useProgress } from "../../progress/ProgressProvider";
import { BountyTeaser } from "../bounties/BountyTeaser";
import { ExpeditionHero } from "../home/ExpeditionHero";
import { LessonCatalog } from "../home/LessonCatalog";
import { MissionControl } from "../home/MissionControl";
import { useDocumentTitle } from "../ui/use-document-title";
import { PageMain } from "../ui/layout";
import { SiteFooter } from "../ui/SiteFooter";

export function LessonCatalogPage() {
  const { progress } = useProgress();
  useDocumentTitle();

  const entries = trailEntries(learningPath, progress);
  const summary = trailProgress(entries);
  const returning = isReturningLearner(learningPath, progress);
  const mission = missionState(entries, progress, returning);

  return (
    <>
      <PageMain width="wide">
        <div className="space-y-10">
          <ExpeditionHero compact={returning} />

          {/* Section order decided in issue 227: the bounty sits beside Mission Control
              from 1024px and below it on smaller screens; Expeditions follow the trail. */}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] lg:items-start">
            <MissionControl state={mission} summary={summary} trailAnchor="trail-heading" />
            <BountyTeaser />
          </div>

          <section aria-labelledby="trail-heading" className="space-y-4">
            <h2
              id="trail-heading"
              className="scroll-mt-24 font-display text-section font-bold text-ff-heading"
            >
              The learning trail
            </h2>

            <LessonCatalog entries={entries} />
          </section>

          <section aria-labelledby="expeditions-heading" className="space-y-4">
            <h2 id="expeditions-heading" className="text-2xl font-bold">
              Frontier Expeditions
            </h2>
            <p className="text-ff-muted">
              A multi-stage project that puts the trail's lessons to work: build a real service, then keep it correct
              under load and through failures.
            </p>
            <ul className="space-y-3">
              {expeditionLinks.map((link) => (
                <li key={link.id} className="rounded-panel border border-ff-heading bg-ff-surface p-5">
                  <h3 className="text-lg font-semibold">
                    <Link
                      to={getExpeditionPath(link)}
                      className="inline-flex min-h-11 items-center hover:decoration-2 hover:underline"
                    >
                      {link.title}
                    </Link>
                  </h3>
                  <p className="text-sm text-ff-muted">{link.summary}</p>
                  <ExpeditionStatus passed={passedStages(progress, link.slug).length} total={expeditionStages(link.slug).length} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </PageMain>
      <SiteFooter />
    </>
  );
}

/** Where the learner stands in an expedition: plain counts, no streaks or scores (7.6). */
function ExpeditionStatus({ passed, total }: { passed: number; total: number }) {
  if (total === 0 || passed === 0) return null;
  return (
    <p className="mt-2 text-sm font-semibold text-ff-heading">
      {passed === total ? `All ${total} stages passed` : `${passed} of ${total} stages passed`}
    </p>
  );
}
