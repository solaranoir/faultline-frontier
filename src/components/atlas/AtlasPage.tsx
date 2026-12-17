import { useId, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { overviewArt } from "../../atlas/art";
import { destinationPath, destinationsById, destinationsIn, DIRECTORY_PATH, territoryPath, territoryTitle } from "../../atlas/destinations";
import { routeProgress, routeProgressText, territoryProgress, territoryProgressText, type AtlasProgress } from "../../atlas/selectors";
import { routePath, ROUTES_PATH } from "../../atlas/trail-guide";
import { overviewFraction, placementToOverview } from "../../atlas/viewport";
import { placements, routes } from "../../content/atlas";
import { labNodeId, missionNodeId } from "../../content/atlas/graph";
import type { AtlasRoute } from "../../content/atlas/schemas";
import { isTerritoryId, OVERVIEW_VIEWBOX, territories, territoriesById, type Territory } from "../../content/atlas/territories";
import { useProgress } from "../../progress/ProgressProvider";
import { Breadcrumb } from "../ui/Breadcrumb";
import { Button, ButtonLink } from "../ui/Button";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { useDocumentTitle } from "../ui/use-document-title";
import { ProgressUnavailableNotice } from "./AtlasStatus";
import { RouteStopMarker, TerritoryMarker } from "./MapMarkers";
import { MapViewport, type MapMarker } from "./MapViewport";
import { INSPECTOR_QUERY, MAP_QUERY, useMediaQuery } from "./use-media-query";

const placementByNode = new Map(placements.map((p) => [p.nodeId, p]));

/** A route's required missions as overview fractions, in order. */
function routeStops(route: AtlasRoute) {
  return route.required.flatMap((step, index) => {
    const placement = placementByNode.get(missionNodeId(step.lessonSlug));
    const destination = destinationsById.get(missionNodeId(step.lessonSlug));
    if (!placement || !destination) return [];
    const point = placementToOverview(placement);
    const [u, v] = overviewFraction(point);
    return [{ number: index + 1, destination, point, u, v }];
  });
}

/**
 * The Frontier Atlas overview (P5-04-01, `/atlas`): the six territories on
 * the authored map, a territory inspector, and an Atlas Route overlay.
 *
 * - Selection is `?territory=`, the overlay `?route=`; both are in the URL,
 *   so links share them and back and forward restore them. Pan and zoom
 *   stay local.
 * - Selecting a territory never navigates; "Enter" does (explicit levels:
 *   overview, territory, destination).
 * - Below 768px a switcher chooses between the map and the territory list.
 *   The list is always the full equivalent of the map.
 */
export default function AtlasPage() {
  useDocumentTitle("Frontier Atlas");
  const { progress, loadStatus } = useProgress();
  const atlas: AtlasProgress = { progress, loadStatus };
  const [params, setParams] = useSearchParams();
  const wide = useMediaQuery(INSPECTOR_QUERY);
  const roomy = useMediaQuery(MAP_QUERY);
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const navigate = useNavigate();
  const searchId = useId();

  const territoryParam = params.get("territory") ?? "";
  const selected = isTerritoryId(territoryParam) ? territoriesById.get(territoryParam) : undefined;
  const route = routes.find((r) => r.id === params.get("route"));
  const stops = route ? routeStops(route) : [];

  const paramsWith = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next;
  };
  const hrefWith = (changes: Record<string, string | undefined>) => {
    const query = paramsWith(changes).toString();
    return query ? `/atlas?${query}` : "/atlas";
  };

  const markers: MapMarker[] = [
    ...territories.map((territory) => ({
      id: territory.id,
      u: territory.anchor.x,
      v: territory.anchor.y,
      node: <TerritoryMarker title={territory.title} to={hrefWith({ territory: territory.id })} selected={territory.id === selected?.id} u={territory.anchor.x} />,
    })),
    ...stops.map((stop) => ({
      id: `stop-${stop.number}`,
      u: stop.u,
      v: stop.v,
      node: <RouteStopMarker number={stop.number} title={stop.destination.title} to={destinationPath(stop.destination)} />,
    })),
  ];

  const overlay =
    stops.length > 1 ? (
      <g>
        <polyline points={stops.map((s) => s.point.join(",")).join(" ")} fill="none" className="stroke-ff-background" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <polyline points={stops.map((s) => s.point.join(",")).join(" ")} fill="none" className="stroke-ff-heading" strokeWidth={3} strokeDasharray="8 6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </g>
    ) : undefined;

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get("q")?.toString().trim() ?? "";
    navigate(query ? `${DIRECTORY_PATH}?${new URLSearchParams({ q: query })}` : DIRECTORY_PATH);
  };

  const showMap = roomy || mobileView === "map";
  const showList = roomy || mobileView === "list";

  const inspector = (
    <div className="space-y-6">
      {selected ? (
        <TerritorySummary territory={selected} atlas={atlas} clearTo={hrefWith({ territory: undefined })} level={wide ? 2 : 3} />
      ) : (
        <div className="space-y-2">
          <h2 className="font-display text-card font-bold text-ff-heading">Choose a territory</h2>
          <p className="text-body text-ff-muted">Select a territory on the map or in the list to see what's there, then enter it.</p>
        </div>
      )}
      <RoutePicker route={route} onChange={(id) => setParams(paramsWith({ route: id }), { preventScrollReset: true })} />
      {route && <RouteDetails route={route} atlas={atlas} clearTo={hrefWith({ route: undefined })} />}
    </div>
  );

  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Atlas" }]} />

      <header className="space-y-3">
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">Frontier Atlas</h1>
        <p className="max-w-3xl text-body text-ff-muted">
          The six territories of the Frontier, and every mission and lab in them. Choose a territory to explore it, or
          show an Atlas Route across the map. <TextLink to={ROUTES_PATH}>Atlas Routes</TextLink> are curated paths, the{" "}
          <TextLink to="/atlas/network">Engineering Network</TextLink> shows how the concepts connect, and the{" "}
          <TextLink to={DIRECTORY_PATH}>Frontier Directory</TextLink> lists everything.
        </p>
        <form role="search" aria-label="Search the atlas" onSubmit={search} className="flex max-w-xl flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <label htmlFor={searchId} className="block text-caption font-semibold">
              Search destinations
            </label>
            <input id={searchId} name="q" type="search" className="min-h-11 w-full min-w-0 rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control" />
          </div>
          <Button type="submit" variant="secondary">
            Search the directory
          </Button>
        </form>
      </header>

      {loadStatus === "unavailable" && <ProgressUnavailableNotice />}

      {!roomy && (
        <div role="group" aria-label="Show the atlas as" className="flex gap-2">
          <Button variant="secondary" pressed={mobileView === "map"} onClick={() => setMobileView("map")}>
            Map
          </Button>
          <Button variant="secondary" pressed={mobileView === "list"} onClick={() => setMobileView("list")}>
            List
          </Button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
        <div className="min-w-0 space-y-8">
          {showMap && (
            <section aria-label="Map">
              <MapViewport
                art={overviewArt}
                viewBox={OVERVIEW_VIEWBOX}
                label="Map of the Frontier"
                markers={markers}
                markersLabel={route ? `Territories, and the stops of ${route.title}` : "Territories"}
                overlay={overlay}
              />
            </section>
          )}
          {!wide && showMap && <div className="rounded-panel border border-ff-border bg-ff-surface p-4">{inspector}</div>}
          {showList && <TerritoryList atlas={atlas} selectedId={selected?.id} hrefWith={hrefWith} onShow={() => setMobileView("map")} />}
        </div>
        {wide && (
          <aside aria-label="Atlas inspector" className="min-w-0 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6 lg:sticky lg:top-24">
            {inspector}
          </aside>
        )}
      </div>
    </PageMain>
  );
}

function TerritorySummary({ territory, atlas, clearTo, level }: { territory: Territory; atlas: AtlasProgress; clearTo: string; level: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3";
  const all = destinationsIn(territory.id);
  const missions = all.filter((d) => d.kind === "mission").length;
  const labs = all.length - missions;
  const counted = territoryProgressText(territoryProgress(all, atlas));
  return (
    <section aria-label={`${territory.title} summary`} className="space-y-3">
      <p className="font-mono text-meta uppercase text-ff-muted">Territory · {territory.landmark}</p>
      <Heading className="font-display text-card font-bold text-ff-heading">{territory.title}</Heading>
      <p className="text-body">
        {missions} {missions === 1 ? "mission" : "missions"}
        {labs > 0 && `, ${labs} ${labs === 1 ? "lab" : "labs"}`}
      </p>
      {counted && <p className="text-caption font-semibold">{counted}</p>}
      <ButtonLink to={territoryPath(territory.id)} icon="arrow">
        Enter {territory.title}
      </ButtonLink>
      <p>
        <TextLink to={clearTo} preventScrollReset className="inline-flex min-h-11 items-center text-caption">
          Clear selection
        </TextLink>
      </p>
    </section>
  );
}

function RoutePicker({ route, onChange }: { route?: AtlasRoute; onChange: (id: string | undefined) => void }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-caption font-semibold">
        Show an Atlas Route
      </label>
      <select
        id={id}
        value={route?.id ?? ""}
        onChange={(event) => onChange(event.target.value || undefined)}
        className="min-h-11 w-full min-w-0 rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control"
      >
        <option value="">No route</option>
        {routes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.title}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The selected route's stops as an ordered list: the overlay's full text equivalent. */
function RouteDetails({ route, atlas, clearTo }: { route: AtlasRoute; atlas: AtlasProgress; clearTo: string }) {
  return (
    <section aria-label={`${route.title} route`} className="space-y-3">
      <h2 className="font-display text-card font-bold text-ff-heading">{route.title}</h2>
      <p className="text-body">{route.objective}</p>
      <p className="text-caption font-semibold">{routeProgressText(routeProgress(route, atlas))}</p>
      <ol className="list-decimal space-y-2 pl-6 [overflow-wrap:anywhere]">
        {route.required.map((step) => {
          const destination = destinationsById.get(missionNodeId(step.lessonSlug));
          if (!destination) return null;
          return (
            <li key={step.lessonSlug} className="pl-1">
              <TextLink to={destinationPath(destination)}>{destination.title}</TextLink>{" "}
              <span className="text-caption text-ff-muted">({territoryTitle(destination.territoryId)})</span>
            </li>
          );
        })}
      </ol>
      {route.supplementaryLabs.length > 0 && (
        <div className="space-y-1">
          <h3 className="font-semibold text-ff-heading">Labs to try alongside</h3>
          <ul className="list-disc space-y-1 pl-6">
            {route.supplementaryLabs.map((lab) => {
              const destination = destinationsById.get(labNodeId(lab.labId));
              return destination ? (
                <li key={lab.labId}>
                  <TextLink to={destinationPath(destination)}>{destination.title}</TextLink>
                </li>
              ) : null;
            })}
          </ul>
          <p className="text-caption text-ff-muted">Labs never count toward a route's progress.</p>
        </div>
      )}
      <p className="flex flex-wrap gap-x-4">
        <TextLink to={routePath(route.id)} className="inline-flex min-h-11 items-center text-caption">
          Open the route
        </TextLink>
        <TextLink to={clearTo} preventScrollReset className="inline-flex min-h-11 items-center text-caption">
          Hide the route
        </TextLink>
      </p>
    </section>
  );
}

type TerritoryListProps = {
  atlas: AtlasProgress;
  selectedId?: string;
  hrefWith: (changes: Record<string, string | undefined>) => string;
  /** On small screens, showing a territory on the map switches to the map. */
  onShow: () => void;
};

function TerritoryList({ atlas, selectedId, hrefWith, onShow }: TerritoryListProps) {
  return (
    <section aria-labelledby="territory-list-heading" className="space-y-3">
      <h2 id="territory-list-heading" className="font-display text-section font-bold text-ff-heading">
        Territories
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {territories.map((territory) => {
          const all = destinationsIn(territory.id);
          const counted = territoryProgressText(territoryProgress(all, atlas));
          return (
            <li key={territory.id} className={`min-w-0 space-y-1 rounded-panel border p-4 ${territory.id === selectedId ? "border-2 border-ff-accent bg-ff-surface" : "border-ff-border bg-ff-surface"}`}>
              <h3 className="text-card font-semibold">
                <TextLink to={territoryPath(territory.id)}>{territory.title}</TextLink>
              </h3>
              <p className="text-caption text-ff-muted">{territory.landmark}</p>
              {counted && <p className="text-caption font-semibold">{counted}</p>}
              <TextLink to={hrefWith({ territory: territory.id })} onClick={onShow} preventScrollReset className="inline-flex min-h-11 items-center text-caption" aria-label={`Show on the map: ${territory.title}`}>
                Show on the map
              </TextLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
