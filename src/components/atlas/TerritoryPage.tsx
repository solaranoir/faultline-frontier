import { useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { territoryArt } from "../../atlas/art";
import { destinationsIn, DIRECTORY_PATH, territoryPath } from "../../atlas/destinations";
import {
  DEFAULT_DIRECTORY_FILTERS,
  directoryFiltersToParams,
  filterDestinations,
  isDefaultDirectoryFilters,
  parseDirectoryFilters,
  type DirectoryFilters,
} from "../../atlas/directory-filters";
import { destinationStatus, territoryProgress, territoryProgressText, type AtlasProgress } from "../../atlas/selectors";
import { placements } from "../../content/atlas";
import { TERRITORY_MAP_VIEWBOX } from "../../content/atlas/placements";
import { isTerritoryId, territories, territoriesById } from "../../content/atlas/territories";
import { useProgress } from "../../progress/ProgressProvider";
import { Breadcrumb } from "../ui/Breadcrumb";
import { Button } from "../ui/Button";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { useDocumentTitle } from "../ui/use-document-title";
import { AtlasNotFound } from "./AtlasNotFound";
import { ProgressUnavailableNotice } from "./AtlasStatus";
import { DestinationBriefing } from "./DestinationBriefing";
import { DestinationList } from "./DestinationList";
import { DirectoryFilterControls } from "./DirectoryFilterControls";
import { DestinationMarker } from "./MapMarkers";
import { MapViewport, type MapMarker } from "./MapViewport";
import { INSPECTOR_QUERY, MAP_QUERY, useMediaQuery } from "./use-media-query";

const placementByNode = new Map(placements.map((p) => [p.nodeId, p]));

/**
 * One territory (P5-05-01, `/atlas/territories/:territoryId`): its map, its
 * missions and labs, territory progress, and the destination inspector.
 *
 * - The selected destination is `?destination=<node id>`, and the filters
 *   are `?q=`, `?kind=` and `?status=`, as in the directory. All of them are
 *   in the URL, so back and forward restore them; pan and zoom stay local.
 * - The filters apply to the map's markers and to the list alike.
 * - From 1024px the briefing sits in an inspector beside the map and list.
 *   Below 1024px it opens under the map, or inline under its list item.
 *   Below 768px a switcher shows either the list (the default) or the map.
 */
export default function TerritoryPage() {
  const { territoryId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const { progress, loadStatus } = useProgress();
  const wide = useMediaQuery(INSPECTOR_QUERY);
  const roomy = useMediaQuery(MAP_QUERY);
  const [mobileView, setMobileView] = useState<"map" | "list">("list");
  const search = useRef<HTMLInputElement>(null);
  const territory = isTerritoryId(territoryId) ? territoriesById.get(territoryId) : undefined;
  useDocumentTitle(territory?.title);

  if (!territory) return <AtlasNotFound />;

  const atlas: AtlasProgress = { progress, loadStatus };
  const all = destinationsIn(territory.id);
  const filters: DirectoryFilters = { ...parseDirectoryFilters(params), territory: "all" };
  const visible = filterDestinations(all, filters, atlas);
  const missions = visible.filter((d) => d.kind === "mission");
  const labs = visible.filter((d) => d.kind === "lab");
  const requested = params.get("destination");
  const selected = requested ? all.find((d) => d.nodeId === requested) : undefined;
  const counted = territoryProgressText(territoryProgress(all, atlas));
  const base = territoryPath(territory.id);

  const query = (destination?: string, next: DirectoryFilters = filters) => {
    const result = directoryFiltersToParams(next);
    if (destination) result.set("destination", destination);
    return result;
  };
  const selectHref = (nodeId?: string) => {
    const text = query(nodeId).toString();
    return text ? `${base}?${text}` : base;
  };
  const updateFilters = (next: DirectoryFilters, typing = false) =>
    setParams(query(selected?.nodeId, next), { replace: typing, preventScrollReset: true });
  const resetFilters = () => {
    updateFilters(DEFAULT_DIRECTORY_FILTERS);
    search.current?.focus();
  };

  const markers: MapMarker[] = visible.flatMap((destination) => {
    const placement = placementByNode.get(destination.nodeId);
    if (!placement || placement.mapId !== territory.id) return [];
    return [
      {
        id: destination.nodeId,
        u: placement.x,
        v: placement.y,
        node: (
          <DestinationMarker
            destination={destination}
            status={destinationStatus(destination, atlas)}
            to={selectHref(destination.nodeId)}
            selected={destination.nodeId === selected?.nodeId}
            u={placement.x}
            v={placement.y}
          />
        ),
      },
    ];
  });

  const showMap = roomy || mobileView === "map";
  const showList = roomy || mobileView === "list";
  // Below 1024px with the map showing, the briefing opens under the map; in the list it opens inline.
  const briefingUnderMap = !wide && showMap && !showList;
  const filtered = !isDefaultDirectoryFilters(filters);

  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Atlas", to: "/atlas" }, { label: territory.title }]} />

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

      <DirectoryFilterControls
        filters={filters}
        showStatus={loadStatus === "loaded"}
        showTerritory={false}
        label={`Filter ${territory.title}`}
        onChange={updateFilters}
        onReset={resetFilters}
        searchRef={search}
      />
      {filtered && (
        <p role="status" className="font-mono text-meta text-ff-muted">
          Showing {visible.length} of {all.length} destinations
        </p>
      )}

      {!roomy && (
        <div role="group" aria-label="Show the territory as" className="flex gap-2">
          <Button variant="secondary" pressed={mobileView === "list"} onClick={() => setMobileView("list")}>
            List
          </Button>
          <Button variant="secondary" pressed={mobileView === "map"} onClick={() => setMobileView("map")}>
            Map
          </Button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start">
        <div className="min-w-0 space-y-8">
          {showMap && (
            <section aria-label="Map">
              <MapViewport
                art={territoryArt(territory.id)}
                viewBox={TERRITORY_MAP_VIEWBOX[territory.id]}
                label={`Map of ${territory.title}`}
                markers={markers}
                markersLabel="Destinations"
              />
            </section>
          )}
          {briefingUnderMap && selected && (
            <div className="rounded-panel border border-ff-border bg-ff-elevated p-4">
              <DestinationBriefing destination={selected} atlas={atlas} level={2} closeTo={selectHref()} />
            </div>
          )}

          {showList && (
            <>
              <section aria-labelledby="missions-heading" className="space-y-3">
                <h2 id="missions-heading" className="font-display text-section font-bold text-ff-heading">
                  Missions
                </h2>
                {missions.length === 0 ? (
                  <p className="text-body text-ff-muted">{filtered ? "No missions match these filters." : "No missions in this territory yet."}</p>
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
            </>
          )}
        </div>

        {wide && (
          <aside aria-label="Destination inspector" className="min-w-0 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6 lg:sticky lg:top-24">
            {selected ? (
              <DestinationBriefing destination={selected} atlas={atlas} level={2} closeTo={selectHref()} />
            ) : (
              <div className="space-y-2">
                <h2 className="font-display text-card font-bold text-ff-heading">Choose a destination</h2>
                <p className="text-body text-ff-muted">
                  Select a mission or lab on the map or in the list to see its objectives, activities, concepts and
                  connections.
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
