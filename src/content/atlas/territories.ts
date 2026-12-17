import manifestJson from "../../../docs/design/phase5/assets/cartography-manifest.json";
import { artworkManifest } from "../artwork-manifest";

/**
 * The six Frontier territories (7.5, #88). The 7.5 kit's cartography
 * manifest is canonical for ids, titles, landmarks and overview geometry
 * (#348, decision 1). Each lesson belongs to exactly one territory, taken
 * from its 7.2 art family (#241); the two family names that differ from
 * territory ids are mapped here and nowhere else.
 */
export const TERRITORY_IDS = [
  "breaker-ridge",
  "signal-basin",
  "deadlock-canyon",
  "phantom-flats",
  "the-forge",
  "the-last-outpost",
] as const;

export type TerritoryId = (typeof TERRITORY_IDS)[number];

export type Point = readonly [number, number];

export type Territory = {
  id: TerritoryId;
  title: string;
  landmark: string;
  color: string;
  /** Where the territory sits on the overview, normalised to the overview viewBox. */
  anchor: { x: number; y: number };
  /** Outline in overview viewBox units; each territory map is cropped to it. */
  polygon: readonly Point[];
  /** Box the landmark is drawn inside, as [x1, y1, x2, y2] in overview units (#354). Destinations keep clear of it. */
  landmarkFootprint: readonly [number, number, number, number];
};

type ManifestTerritory = {
  id: string;
  title: string;
  landmark: string;
  color: string;
  anchor: { x: number; y: number };
  polygon: number[][];
  landmarkFootprint: number[];
};

const [vx = 0, vy = 0, vw = 0, vh = 0] = manifestJson.viewBox;
export const OVERVIEW_VIEWBOX: readonly [number, number, number, number] = [vx, vy, vw, vh];

function footprint(entry: ManifestTerritory): Territory["landmarkFootprint"] {
  const [x1, y1, x2, y2] = entry.landmarkFootprint;
  if ([x1, y1, x2, y2].some((value) => typeof value !== "number") || x2 <= x1 || y2 <= y1) {
    throw new Error(`Invalid landmark footprint for ${entry.id}`);
  }
  return [x1, y1, x2, y2];
}

export const territories: readonly Territory[] = (manifestJson.territories as ManifestTerritory[]).map((entry) => {
  if (!isTerritoryId(entry.id)) throw new Error(`Unknown territory in cartography manifest: ${entry.id}`);
  return {
    id: entry.id,
    title: entry.title,
    landmark: entry.landmark,
    color: entry.color,
    anchor: entry.anchor,
    polygon: entry.polygon.map(([x, y]) => [x, y] as const),
    landmarkFootprint: footprint(entry),
  };
});

export const territoriesById: ReadonlyMap<TerritoryId, Territory> = new Map(
  territories.map((territory) => [territory.id, territory])
);

export function isTerritoryId(value: string): value is TerritoryId {
  return (TERRITORY_IDS as readonly string[]).includes(value);
}

/** Art family name (asset-manifest.json) to territory id, where they differ. */
const FAMILY_TERRITORY: Readonly<Record<string, TerritoryId>> = {
  forge: "the-forge",
  "last-outpost": "the-last-outpost",
};

export function territoryForFamily(family: string): TerritoryId | undefined {
  const id = FAMILY_TERRITORY[family] ?? family;
  return isTerritoryId(id) ? id : undefined;
}

/** A lesson's one territory, from its art family. Undefined if the lesson has no artwork entry. */
export function territoryForLesson(slug: string): TerritoryId | undefined {
  const entry = Object.hasOwn(artworkManifest, slug) ? artworkManifest[slug] : undefined;
  return entry ? territoryForFamily(entry.family) : undefined;
}
