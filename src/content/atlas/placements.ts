import { PlacementSchema, type Placement } from "./schemas";
import { territoriesById, type Point, type TerritoryId } from "./territories";

/**
 * Where each mission and lab is drawn on its territory map (P5-03-11).
 * Authored, not derived from the graph. Coordinates are normalised to the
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

export const placements: readonly Placement[] = [
  { nodeId: "mission:circuit-breaker-recovery", mapId: "breaker-ridge", x: 0.491, y: 0.104, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:graceful-degradation", mapId: "breaker-ridge", x: 0.265, y: 0.187, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:distributed-systems-failure-recovery-01", mapId: "breaker-ridge", x: 0.718, y: 0.198, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:backpressure-and-failures", mapId: "breaker-ridge", x: 0.894, y: 0.399, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:retries-and-shutdown", mapId: "breaker-ridge", x: 0.079, y: 0.586, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:tail-latency-and-isolation", mapId: "breaker-ridge", x: 0.212, y: 0.759, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:controlling-downstream-work", mapId: "breaker-ridge", x: 0.318, y: 0.561, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:recovery-stampede", mapId: "breaker-ridge", x: 0.624, y: 0.568, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:cache-creek", mapId: "breaker-ridge", x: 0.924, y: 0.694, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:noisy-neighbor", mapId: "breaker-ridge", x: 0.394, y: 0.835, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:adaptive-limits", mapId: "breaker-ridge", x: 0.641, y: 0.867, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "lab:retry-stampede", mapId: "breaker-ridge", x: 0.153, y: 0.562, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "lab:half-open-stampede", mapId: "breaker-ridge", x: 0.585, y: 0.487, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "lab:cache-creek-lab", mapId: "breaker-ridge", x: 0.847, y: 0.694, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:poison-messages-and-shedding", mapId: "signal-basin", x: 0.607, y: 0.159, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:what-happened-vs-known", mapId: "signal-basin", x: 0.077, y: 0.315, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:vanishing-checkpoint", mapId: "signal-basin", x: 0.929, y: 0.297, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:overloaded-outpost", mapId: "signal-basin", x: 0.426, y: 0.826, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:out-of-order", mapId: "signal-basin", x: 0.929, y: 0.775, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "lab:poisoned-dispatch", mapId: "signal-basin", x: 0.546, y: 0.123, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "lab:checkpoint-paradox-lab", mapId: "signal-basin", x: 0.882, y: 0.364, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "lab:overloaded-outpost-lab", mapId: "signal-basin", x: 0.36, y: 0.826, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:deadlines-and-concurrency", mapId: "deadlock-canyon", x: 0.067, y: 0.148, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:expiring-claim", mapId: "deadlock-canyon", x: 0.927, y: 0.704, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:stale-marshal", mapId: "deadlock-canyon", x: 0.365, y: 0.844, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "lab:lease-expiration-lab", mapId: "deadlock-canyon", x: 0.927, y: 0.6, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:duplicate-writes", mapId: "phantom-flats", x: 0.114, y: 0.13, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:service-boundaries", mapId: "phantom-flats", x: 0.695, y: 0.307, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:outbox-and-replay-safety", mapId: "phantom-flats", x: 0.161, y: 0.555, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:sagas-and-clock-skew", mapId: "phantom-flats", x: 0.258, y: 0.748, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:replication-and-quorums", mapId: "phantom-flats", x: 0.39, y: 0.555, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:data-distribution-and-repair", mapId: "phantom-flats", x: 0.458, y: 0.79, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:last-item", mapId: "phantom-flats", x: 0.606, y: 0.651, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:phantom-commit", mapId: "phantom-flats", x: 0.847, y: 0.529, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:snapshot-smuggler", mapId: "phantom-flats", x: 0.686, y: 0.836, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:two-version-frontier", mapId: "phantom-flats", x: 0.886, y: 0.878, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "lab:phantom-post", mapId: "phantom-flats", x: 0.221, y: 0.159, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "lab:last-item-lab", mapId: "phantom-flats", x: 0.634, y: 0.546, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:taskgroup", mapId: "the-forge", x: 0.05, y: 0.175, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:to-thread", mapId: "the-forge", x: 0.926, y: 0.311, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "mission:context-vars", mapId: "the-forge", x: 0.475, y: 0.864, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "lab:posse-stays-together", mapId: "the-forge", x: 0.05, y: 0.301, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:testing-assumptions", mapId: "the-last-outpost", x: 0.424, y: 0.171, labelAnchor: "right", minDetailLevel: "territory" },
  { nodeId: "mission:green-dashboard", mapId: "the-last-outpost", x: 0.888, y: 0.923, labelAnchor: "left", minDetailLevel: "territory" },
  { nodeId: "lab:silent-outpost", mapId: "the-last-outpost", x: 0.784, y: 0.923, labelAnchor: "left", minDetailLevel: "territory" },
].map((placement) => PlacementSchema.parse(placement));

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
