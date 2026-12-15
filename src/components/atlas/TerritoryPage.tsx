import { Link, useParams, useSearchParams } from "react-router-dom";

import { destinationsIn, DIRECTORY_PATH, territoryPath } from "../../atlas/destinations";
import { territoryProgress, territoryProgressText, type AtlasProgress } from "../../atlas/selectors";
import { isTerritoryId, territories, territoriesById } from "../../content/atlas/territories";
import { useProgress } from "../../progress/ProgressProvider";
import { Breadcrumb } from "../ui/Breadcrumb";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { useDocumentTitle } from "../ui/use-document-title";
import { AtlasNotFound } from "./AtlasNotFound";
import { ProgressUnavailableNotice } from "./AtlasStatus";
import { DestinationBriefing } from "./DestinationBriefing";
import { DestinationList } from "./DestinationList";
import { INSPECTOR_QUERY, useMediaQuery } from "./use-media-query";

/**
 * One territory (P5-05-01, `/atlas/territories/:territoryId`): its missions
 * and labs, territory progress, and the destination inspector. The selected
 * destination is `?destination=<node id>`. From 1024px the briefing sits in
 * an inspector beside the list; below, it opens inline under its item.
 */
export default function TerritoryPage() {
  const { territoryId = "" } = useParams();
  const [params] = useSearchParams();
  const { progress, loadStatus } = useProgress();
  const wide = useMediaQuery(INSPECTOR_QUERY);
  const territory = isTerritoryId(territoryId) ? territoriesById.get(territoryId) : undefined;
  useDocumentTitle(territory?.title);

  if (!territory) return <AtlasNotFound />;

  const atlas: AtlasProgress = { progress, loadStatus };
  const all = destinationsIn(territory.id);
  const missions = all.filter((d) => d.kind === "mission");
  const labs = all.filter((d) => d.kind === "lab");
  const requested = params.get("destination");
  const selected = requested ? all.find((d) => d.nodeId === requested) : undefined;
  const counted = territoryProgressText(territoryProgress(all, atlas));
  const base = territoryPath(territory.id);
  const selectHref = (nodeId?: string) => (nodeId ? `${base}?${new URLSearchParams({ destination: nodeId })}` : base);

  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Frontier Directory", to: DIRECTORY_PATH }, { label: territory.title }]} />

      <header className="space-y-2">
        <p className="font-mono text-meta uppercase text-ff-muted">Frontier territory · {territory.landmark}</p>
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">{territory.title}</h1>
        {counted && <p className="text-body font-semibold">{counted}</p>}
      </header>

      {loadStatus === "unavailable" && <ProgressUnavailableNotice />}

      {requested && !selected && (
        <p role="status" className="rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
          That destination isn't in {territory.title}.{" "}
          <TextLink to={DIRECTORY_PATH}>Find it in the Frontier Directory</TextLink>.
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="missions-heading" className="space-y-3">
            <h2 id="missions-heading" className="font-display text-section font-bold text-ff-heading">
              Missions
            </h2>
            {missions.length === 0 ? (
              <p className="text-body text-ff-muted">No missions in this territory yet.</p>
            ) : (
              <DestinationList destinations={missions} atlas={atlas} selectedId={selected?.nodeId} inline={!wide} selectHref={selectHref} />
            )}
          </section>

          {labs.length > 0 && (
            <section aria-labelledby="labs-heading" className="space-y-3">
              <h2 id="labs-heading" className="font-display text-section font-bold text-ff-heading">
                Labs
              </h2>
              <p className="text-caption text-ff-muted">Extra practice beside a mission. Labs never count toward mission totals.</p>
              <DestinationList destinations={labs} atlas={atlas} selectedId={selected?.nodeId} inline={!wide} selectHref={selectHref} />
            </section>
          )}
        </div>

        {wide && (
          <aside aria-label="Destination inspector" className="min-w-0 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6 lg:sticky lg:top-24">
            {selected ? (
              <DestinationBriefing destination={selected} atlas={atlas} level={2} closeTo={base} />
            ) : (
              <div className="space-y-2">
                <h2 className="font-display text-card font-bold text-ff-heading">Choose a destination</h2>
                <p className="text-body text-ff-muted">
                  Select a mission or lab to see its objectives, activities, concepts and connections.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>

      <nav aria-labelledby="territories-heading" className="space-y-3">
        <h2 id="territories-heading" className="font-display text-section font-bold text-ff-heading">
          Other territories
        </h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          {territories
            .filter((other) => other.id !== territory.id)
            .map((other) => (
              <li key={other.id}>
                <Link to={territoryPath(other.id)} className="inline-flex min-h-11 items-center text-ff-accent underline underline-offset-4 hover:decoration-2">
                  {other.title}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </PageMain>
  );
}
