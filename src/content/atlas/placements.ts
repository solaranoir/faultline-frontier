import placementsJson from "./placements.json";
import { PlacementSchema, type Placement } from "./schemas";
import { territoriesById, type Point, type TerritoryId } from "./territories";

/**
 * Where each mission and lab is drawn on its territory map (P5-03-11).
 * Authored in placements.json, not derived from the graph. The cartography
 * build reads the same file to fade the terrain under each marker. Coordinates are normalised to the
 * territory map's viewBox; each lab sits beside its mission. Overview
 * anchors for the territories themselves come from the cartography manifest
 * (`Territory.anchor`), so they aren't repeated here.
 *
 * `validatePlacements` checks that every point is inside its territory's
 * outline, clear of the others and clear of the landmark's footprint.
 */

/** Each territory map's viewBox (x, y, width, height), from docs/design/phase5/assets/territories. */
export const TERRITORY_MAP_VIEWBOX: Readonly<Record<TerritoryId, readonly [number, number, number, number]>> = {
  "breaker-ridge": [4, 16, 170, 139],
  "signal-basin": [158, 14, 196, 138],
  "deadlock-canyon": [6, 113, 178, 125],
  "phantom-flats": [166, 113, 118, 119],
  "the-forge": [6, 203, 278, 103],
  "the-last-outpost": [229, 125, 125, 181],
};

/** Closest two destinations on one map may be, in map units. */
export const MIN_SEPARATION = 12;
/** Closest a destination may be to its territory's edge, in map units. */
export const EDGE_CLEARANCE = 5;
/** Closest a destination may be to its landmark's footprint (about a marker's radius), in map units (#354). */
export const LANDMARK_CLEARANCE = 6;

export const placements: readonly Placement[] = placementsJson.map((placement) => PlacementSchema.parse(placement));

/** A placement's position in map (overview) units. */
export function toMapUnits(placement: Pick<Placement, "mapId" | "x" | "y">): Point {
  const [x, y, width, height] = TERRITORY_MAP_VIEWBOX[placement.mapId];
  return [x + placement.x * width, y + placement.y * height];
}

function insidePolygon([x, y]: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToEdge([x, y]: Point, polygon: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
  }
  return best;
}

/**
 * Checks placements against the graph: every mission and lab is placed once,
 * on its own territory's map, inside the outline, and clear of the others.
 * Concepts aren't placed. Returns every problem found.
 */
export function validatePlacements(
  list: readonly Placement[],
  nodes: readonly { id: string; kind: string; territoryId: TerritoryId | null }[]
): string[] {
  const errors: string[] = [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const placed = new Map<string, number>();

  for (const placement of list) {
    const parsed = PlacementSchema.safeParse(placement);
    if (!parsed.success) {
      errors.push(`placement ${placement.nodeId}: invalid shape`);
      continue;
    }
    placed.set(placement.nodeId, (placed.get(placement.nodeId) ?? 0) + 1);
    const node = byId.get(placement.nodeId);
    if (!node) {
      errors.push(`placement for unknown node ${placement.nodeId}`);
      continue;
    }
    if (node.kind === "concept") errors.push(`concept ${node.id} has a placement; concepts aren't placed`);
    else if (node.territoryId !== placement.mapId) {
      errors.push(`${node.id} is placed on ${placement.mapId} but belongs to ${node.territoryId}`);
    }
    const territory = territoriesById.get(placement.mapId);
    const point = toMapUnits(placement);
    if (territory && !insidePolygon(point, territory.polygon)) errors.push(`${placement.nodeId} is outside ${placement.mapId}`);
    else if (territory && distanceToEdge(point, territory.polygon) < EDGE_CLEARANCE) {
      errors.push(`${placement.nodeId} is too close to the edge of ${placement.mapId}`);
    }
    if (territory) {
      const [x1, y1, x2, y2] = territory.landmarkFootprint;
      const [px, py] = point;
      const dx = Math.max(x1 - px, 0, px - x2);
      const dy = Math.max(y1 - py, 0, py - y2);
      if (Math.hypot(dx, dy) < LANDMARK_CLEARANCE) errors.push(`${placement.nodeId} covers the ${placement.mapId} landmark`);
    }
  }

  for (const node of nodes) {
    if (node.kind === "concept") continue;
    const count = placed.get(node.id) ?? 0;
    if (count !== 1) errors.push(`${node.id} has ${count} placements, expected 1`);
  }

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (list[i].mapId !== list[j].mapId) continue;
      const [ax, ay] = toMapUnits(list[i]);
      const [bx, by] = toMapUnits(list[j]);
      if (Math.hypot(ax - bx, ay - by) < MIN_SEPARATION) {
        errors.push(`${list[i].nodeId} and ${list[j].nodeId} overlap on ${list[i].mapId}`);
      }
    }
  }

  return errors;
}
