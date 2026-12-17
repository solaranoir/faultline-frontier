import { useParams } from "react-router-dom";

import { destinationPath, destinationsById, DIRECTORY_PATH, territoryTitle } from "../../atlas/destinations";
import { labRecords, missionRecords } from "../../atlas/evidence";
import { destinationStatus, routeProgress, routeProgressText, type AtlasProgress } from "../../atlas/selectors";
import { routePath, ROUTES_PATH } from "../../atlas/trail-guide";
import { ATLAS_REVIEW_STATUS, routes } from "../../content/atlas";
import { labNodeId, missionNodeId } from "../../content/atlas/graph";
import type { AtlasRoute } from "../../content/atlas/schemas";
import { useProgress } from "../../progress/ProgressProvider";
import { Breadcrumb } from "../ui/Breadcrumb";
import { ButtonLink } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { DestinationStatusLabel, ProgressUnavailableNotice } from "./AtlasStatus";
import { TrailGuidePanel } from "./TrailGuidePanel";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** The territories a route crosses, in route order, each once. */
function crossed(route: AtlasRoute): string[] {
  const ids = route.required.map((step) => destinationsById.get(missionNodeId(step.lessonSlug))?.territoryId).filter((id) => id !== undefined);
  return [...new Set(ids)].map(territoryTitle);
}

/** The routes are drafts until the editorial review approves them. */
function DraftNotice() {
  if (ATLAS_REVIEW_STATUS !== "review-required") return null;
  return (
    <p role="note" className="flex items-start gap-2 rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
      <Icon name="info" className="mt-1 shrink-0" />
      <span>
        <strong className="font-semibold">Draft routes.</strong> Their stops and wording are still being reviewed and may
        change. Every mission on them is already open.
      </span>
    </p>
  );
}

/** `/atlas/routes`: the five Atlas Routes, and the Trail Guide without a route. */
export function RoutesPage() {
  useDocumentTitle("Atlas Routes");
  const { progress, loadStatus } = useProgress();
  const atlas: AtlasProgress = { progress, loadStatus };
  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Atlas", to: "/atlas" }, { label: "Atlas Routes" }]} />
      <header className="space-y-2">
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">Atlas Routes</h1>
        <p className="max-w-3xl text-body text-ff-muted">
          Curated paths across territories, each built around one engineering goal. A route only counts its required
          missions; its labs are extra practice.
        </p>
      </header>
      <DraftNotice />
      {loadStatus === "unavailable" && <ProgressUnavailableNotice />}
      <TrailGuidePanel atlas={atlas} />
      <section aria-labelledby="routes-heading" className="space-y-3">
        <h2 id="routes-heading" className="font-display text-section font-bold text-ff-heading">
          Routes
        </h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {routes.map((route) => (
            <li key={route.id} className="min-w-0 space-y-2 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6 [overflow-wrap:anywhere]">
              <h3 className="text-card font-semibold">
                <TextLink to={routePath(route.id)}>{route.title}</TextLink>
              </h3>
              <p className="text-body">{route.objective}</p>
              <p className="text-caption text-ff-muted">
                {route.required.length} missions across {crossed(route).join(", ")}
              </p>
              <p className="text-caption font-semibold">{routeProgressText(routeProgress(route, atlas))}</p>
            </li>
          ))}
        </ul>
      </section>
    </PageMain>
  );
}

/** `/atlas/routes/:routeId`: one route, its stops, its labs, progress and the Trail Guide. */
export function RoutePage() {
  const { routeId = "" } = useParams();
  const route = routes.find((r) => r.id === routeId);
  useDocumentTitle(route ? route.title : NOT_FOUND_TITLE);
  const { progress, loadStatus } = useProgress();
  const atlas: AtlasProgress = { progress, loadStatus };

  if (!route) {
    return (
      <PageMain width="reading" className="space-y-4">
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">Route not found</h1>
        <p className="text-body">There's no Atlas Route at this address. The link may be old or mistyped.</p>
        <ul className="space-y-1">
          <li>
            <TextLink to={ROUTES_PATH}>See every Atlas Route</TextLink>
          </li>
          <li>
            <TextLink to={DIRECTORY_PATH}>Browse the Frontier Directory</TextLink>
          </li>
        </ul>
      </PageMain>
    );
  }

  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Atlas", to: "/atlas" }, { label: "Atlas Routes", to: ROUTES_PATH }, { label: route.title }]} />
      <header className="space-y-2">
        <p className="font-mono text-meta uppercase text-ff-muted">Atlas Route · {crossed(route).join(" → ")}</p>
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">{route.title}</h1>
        <p className="text-body font-semibold">{route.objective}</p>
        <p className="max-w-3xl text-body text-ff-muted">{route.rationale}</p>
        <p className="text-body font-semibold">{routeProgressText(routeProgress(route, atlas))}</p>
        <ButtonLink to={`/atlas?route=${route.id}`} variant="secondary" icon="trail">
          Show on the atlas map
        </ButtonLink>
      </header>

      <DraftNotice />
      {loadStatus === "unavailable" && <ProgressUnavailableNotice />}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="stops-heading" className="space-y-3">
            <h2 id="stops-heading" className="font-display text-section font-bold text-ff-heading">
              Required missions
            </h2>
            <ol className="space-y-3">
              {route.required.map((step, index) => {
                const destination = destinationsById.get(missionNodeId(step.lessonSlug));
                if (!destination) return null;
                const status = destinationStatus(destination, atlas);
                const records = missionRecords(step.lessonSlug, atlas);
                return (
                  <li key={step.lessonSlug} className="min-w-0 space-y-2 rounded-panel border border-ff-border bg-ff-surface p-4 [overflow-wrap:anywhere]">
                    <p className="font-mono text-meta uppercase text-ff-muted">
                      Stop {index + 1} · {territoryTitle(destination.territoryId)}
                    </p>
                    <h3 className="text-card font-semibold">
                      <TextLink to={destination.href}>{destination.title}</TextLink>
                    </h3>
                    <p className="text-body">{step.rationale}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      {status && <DestinationStatusLabel status={status} />}
                      <TextLink to={destinationPath(destination)} className="inline-flex min-h-11 items-center text-caption">
                        Briefing
                      </TextLink>
                    </div>
                    {records && records.length > 0 && (
                      <details className="text-caption">
                        <summary className="inline-flex min-h-11 cursor-pointer items-center text-ff-accent">Your records</summary>
                        <ul className="list-disc space-y-1 pl-6">
                          {records.map((record) => (
                            <li key={record.label}>
                              {record.label} on {dateFormat.format(new Date(record.at))}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {route.supplementaryLabs.length > 0 && (
            <section aria-labelledby="route-labs-heading" className="space-y-3">
              <h2 id="route-labs-heading" className="font-display text-section font-bold text-ff-heading">
                Labs to try alongside
              </h2>
              <p className="text-caption text-ff-muted">Labs never count toward a route's progress.</p>
              <ul className="space-y-3">
                {route.supplementaryLabs.map((lab) => {
                  const destination = destinationsById.get(labNodeId(lab.labId));
                  if (!destination) return null;
                  const records = labRecords(lab.labId, destination.lessonSlug, atlas);
                  return (
                    <li key={lab.labId} className="min-w-0 space-y-1 rounded-panel border border-ff-border bg-ff-surface p-4 [overflow-wrap:anywhere]">
                      <h3 className="text-card font-semibold">
                        <TextLink to={destination.href}>{destination.title}</TextLink>
                      </h3>
                      <p className="text-body">{lab.rationale}</p>
                      {records ? (
                        <p className="text-caption text-ff-muted">
                          {records.runs === 0
                            ? "Not run yet"
                            : `Run ${records.runs === 1 ? "once" : `${records.runs} times`}${records.allGoalsMet > 0 ? `, ${records.allGoalsMet} with every goal met` : ""}`}
                        </p>
                      ) : (
                        <DestinationStatusLabel status="unknown" />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
        <TrailGuidePanel atlas={atlas} route={route} />
      </div>
    </PageMain>
  );
}
