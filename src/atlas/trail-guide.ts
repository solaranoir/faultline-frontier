import { atlasIndex } from "../content/atlas";
import { incomingEdges, labNodeId, missionNodeId, outgoingEdges, type GraphIndex } from "../content/atlas/graph";
import type { AtlasRoute } from "../content/atlas/schemas";
import { labsByLesson } from "../content/labs";
import { learningPath } from "../content/registry";
import { missionStatus, type AtlasProgress, type DestinationStatus } from "./selectors";

/**
 * The Trail Guide (7.5, #112): at most one suggestion for what to do next,
 * with the rule that chose it and the ids behind it. Deterministic: rules in
 * a fixed priority, ties broken by authored order and then by id. No
 * scoring, nothing random, and nothing that implies competency.
 *
 * Priority (kit ARCHITECTURE, "Trail Guide"):
 *   1. continue-route: the selected route's next unfinished required mission
 *   2. resume-mission: a mission already started and not yet cleared
 *   3. related-lab: a lab beside the route (or the missions in progress) not run yet
 *   4. related-mission: a not-started mission the graph connects to them
 *   5. review-foundation: an unfinished recommended prerequisite of them
 *   6. start-here: the route's first mission, or the trail's
 *
 * Unknown progress is not treated as unfinished: when progress couldn't be
 * read there is no suggestion. Unavailable lessons are never suggested.
 */

export type TrailGuideRule = "continue-route" | "resume-mission" | "related-lab" | "related-mission" | "review-foundation" | "start-here";

export const RULE_ORDER: readonly TrailGuideRule[] = ["continue-route", "resume-mission", "related-lab", "related-mission", "review-foundation", "start-here"];

export type Recommendation = {
  rule: TrailGuideRule;
  /** The suggested destination's node id. */
  target: string;
  /** Node ids that justify it (the route's missions, the mission it relates to). */
  because: string[];
};

export type TrailGuideInput = {
  atlas: AtlasProgress;
  route?: Pick<AtlasRoute, "id" | "required" | "supplementaryLabs">;
  /** Lessons in authored (trail) order. */
  trail?: readonly string[];
  /** False for a lesson that can't be opened yet (release gating). */
  isAvailable?: (lessonSlug: string) => boolean;
  /** Lab id to its lesson slug, for every shipped lab. */
  labs?: ReadonlyMap<string, string>;
  index?: GraphIndex;
  status?: (lessonSlug: string, atlas: AtlasProgress) => DestinationStatus;
};

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const LINKS = new Set(["related", "extends", "mitigates", "contrasts", "recommended-prerequisite"]);

const defaultTrail = learningPath.map(({ lesson }) => lesson.slug);
const defaultLabs = new Map(Object.values(labsByLesson).map((lab) => [lab.id, lab.lessonSlug]));

export function trailGuide(input: TrailGuideInput): Recommendation | undefined {
  const { atlas, route } = input;
  if (atlas.loadStatus !== "loaded") return undefined;
  const trail = input.trail ?? defaultTrail;
  const index = input.index ?? atlasIndex;
  const labs = input.labs ?? defaultLabs;
  const known = new Set(trail);
  const available = (slug: string) => known.has(slug) && (input.isAvailable?.(slug) ?? true);
  const statusOf = (slug: string) => (input.status ?? missionStatus)(slug, atlas);
  const order = new Map(trail.map((slug, i) => [slug, i]));
  const byTrail = (a: string, b: string) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity) || cmp(a, b);
  const unfinished = (slug: string) => statusOf(slug) !== "cleared";

  const routeMissions = route ? route.required.map((step) => step.lessonSlug).filter(available) : [];

  // 1. The route's next unfinished required mission, in route order.
  const next = routeMissions.find(unfinished);
  if (route && next) return { rule: "continue-route", target: missionNodeId(next), because: routeMissions.map(missionNodeId) };

  // 2. A mission already started anywhere, in trail order.
  const started = [...trail].filter((slug) => available(slug) && statusOf(slug) === "in-progress").sort(byTrail);
  if (started.length > 0) return { rule: "resume-mission", target: missionNodeId(started[0]), because: [missionNodeId(started[0])] };

  // The missions the remaining rules relate to: the route's, or those already cleared.
  const anchors = route ? routeMissions : trail.filter((slug) => available(slug) && statusOf(slug) === "cleared");
  if (anchors.length === 0) return startHere();

  // 3. A lab beside the anchors that hasn't been run yet: the route's own labs first, then trail order.
  const runs = (labId: string, lessonSlug: string) => (atlas.progress.lessons[lessonSlug]?.labRuns ?? []).filter((run) => run.labId === labId).length;
  const labCandidates = [
    ...(route?.supplementaryLabs.map((lab) => lab.labId) ?? []),
    ...[...labs].filter(([, lessonSlug]) => anchors.includes(lessonSlug)).sort((a, b) => byTrail(a[1], b[1]) || cmp(a[0], b[0])).map(([labId]) => labId),
  ];
  for (const labId of labCandidates) {
    const lessonSlug = labs.get(labId);
    if (!lessonSlug || !available(lessonSlug) || !index.nodesById.has(labNodeId(labId))) continue;
    if (runs(labId, lessonSlug) === 0) return { rule: "related-lab", target: labNodeId(labId), because: [missionNodeId(lessonSlug)] };
  }

  // 4. A not-started mission the graph connects to an anchor (either direction), by trail order.
  const related = new Map<string, string>();
  for (const anchor of [...anchors].sort(byTrail)) {
    const id = missionNodeId(anchor);
    for (const edge of [...outgoingEdges(index, id), ...incomingEdges(index, id)]) {
      if (!LINKS.has(edge.relationship)) continue;
      const other = edge.from === id ? edge.to : edge.from;
      const node = index.nodesById.get(other);
      if (node?.kind !== "mission" || !available(node.lessonSlug) || anchors.includes(node.lessonSlug)) continue;
      if (statusOf(node.lessonSlug) === "not-started" && !related.has(node.lessonSlug)) related.set(node.lessonSlug, id);
    }
  }
  const relatedSlug = [...related.keys()].sort(byTrail)[0];
  if (relatedSlug) return { rule: "related-mission", target: missionNodeId(relatedSlug), because: [related.get(relatedSlug)!] };

  // 5. An unfinished recommended prerequisite of an anchor.
  const foundations = new Map<string, string>();
  for (const anchor of anchors) {
    const id = missionNodeId(anchor);
    for (const edge of incomingEdges(index, id)) {
      if (edge.relationship !== "recommended-prerequisite") continue;
      const node = index.nodesById.get(edge.from);
      if (node?.kind !== "mission" || !available(node.lessonSlug)) continue;
      if (unfinished(node.lessonSlug) && !foundations.has(node.lessonSlug)) foundations.set(node.lessonSlug, id);
    }
  }
  const foundation = [...foundations.keys()].sort(byTrail)[0];
  if (foundation) return { rule: "review-foundation", target: missionNodeId(foundation), because: [foundations.get(foundation)!] };

  return startHere();

  // 6. Where the route, or the trail, begins, if it isn't cleared.
  function startHere(): Recommendation | undefined {
    const first = route ? routeMissions[0] : trail.find(available);
    if (!first || !unfinished(first)) return undefined;
    return { rule: "start-here", target: missionNodeId(first), because: route ? routeMissions.map(missionNodeId) : [] };
  }
}

export const ROUTES_PATH = "/atlas/routes";
export const routePath = (routeId: string) => `${ROUTES_PATH}/${routeId}`;
