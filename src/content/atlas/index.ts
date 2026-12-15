import { conceptMap } from "../concept-map";
import { concepts } from "../concepts";
import { labsByLesson } from "../labs";
import { learningPath } from "../registry";
import { conceptDefinitions } from "./concept-definitions";
import { editorialEdges } from "./editorial-edges";
import { buildGraph, buildIndex, type GraphReferences } from "./graph";
import { placements } from "./placements";
import { routes } from "./routes";
import { territoryForLesson } from "./territories";

/**
 * The Frontier Atlas registry (7.5, #88). It references lessons, labs and
 * concepts by id and never copies their prose or completion. atlas.test.ts
 * runs every validator against this data, so an invalid registry fails CI
 * rather than reaching the page.
 *
 * Review state: derived edges (lesson prerequisites, the concept map) come
 * from reviewed content. Concept definitions, editorial edges and route
 * wording were approved by the owner on 2026-12-15 (#350; P5-03-08,
 * P5-03-09). Set this back to "review-required" while a later change to
 * them awaits review: the route pages then show a "Draft routes" notice.
 */
export const ATLAS_REVIEW_STATUS: "review-required" | "approved" = "approved";

export const atlasGraph = buildGraph({
  lessons: learningPath.map(({ lesson }) => ({ slug: lesson.slug, title: lesson.title, prerequisites: lesson.prerequisites })),
  labs: Object.values(labsByLesson).map((lab) => ({ id: lab.id, title: lab.title, lessonSlug: lab.lessonSlug })),
  concepts,
  conceptMap,
  territoryForLesson,
  editorialEdges,
});

export const atlasIndex = buildIndex(atlasGraph);

export const atlasReferences: GraphReferences = {
  lessons: new Set(learningPath.map(({ lesson }) => lesson.slug)),
  labs: new Map(Object.values(labsByLesson).map((lab) => [lab.id, lab.lessonSlug])),
  concepts: new Set(concepts.map((concept) => concept.id)),
};

export { conceptDefinitions, placements, routes };
export { neighborhood, incomingEdges, outgoingEdges } from "./graph";
export { territories, territoriesById, type TerritoryId } from "./territories";
export type { AtlasEdge, AtlasGraph, AtlasNode, AtlasRoute, Placement, Relationship } from "./schemas";
