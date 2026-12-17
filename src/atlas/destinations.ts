import { atlasIndex, conceptDefinitions } from "../content/atlas";
import { incomingEdges, outgoingEdges, type GraphIndex } from "../content/atlas/graph";
import type { AtlasNode, Relationship } from "../content/atlas/schemas";
import { territoriesById, TERRITORY_IDS, type TerritoryId } from "../content/atlas/territories";
import { concepts } from "../content/concepts";
import { labsByLesson } from "../content/labs";
import { getLessonPath, learningPath, type LearningModule } from "../content/registry";
import { workspaceTabs } from "../components/workspace/workspace-tabs";
import type { Lesson } from "../schemas/lesson";

/**
 * Atlas destinations (7.5, #110): every mission and lab node in the
 * curriculum graph, resolved to the content it names. The map (#89), the
 * territory view and the Frontier Directory all read this one list, so they
 * always show the same destinations.
 *
 * Nothing here reads progress: see selectors.ts. Content is referenced,
 * never copied, and metadata a lesson or lab doesn't have is left out.
 */

export type Activity = { label: string; href: string };
export type ConceptRef = { id: string; title: string; definition?: string };

type DestinationBase = {
  /** Graph node id, e.g. `mission:circuit-breaker-recovery`. Also the URL selection value. */
  nodeId: string;
  territoryId: TerritoryId;
  title: string;
  summary: string;
  /** The existing route the destination opens. */
  href: string;
  /** The lesson the destination belongs to (a lab's lesson, for labs). */
  lessonSlug: string;
  /** Position of that lesson on the trail, from 1: the default order everywhere. */
  trailNumber: number;
  /** Concepts the graph applies here (`applied-in` edges), by title. */
  concepts: readonly ConceptRef[];
};

export type MissionDestination = DestinationBase & {
  kind: "mission";
  category: Lesson["category"];
  difficulty: Lesson["difficulty"];
  estimatedMinutes: number;
  objectives: readonly string[];
  activities: readonly Activity[];
};

export type LabDestination = DestinationBase & {
  kind: "lab";
  labId: string;
  /** The lesson's title, so the lab can say where it lives. */
  lessonTitle: string;
};

export type Destination = MissionDestination | LabDestination;

const DIFFICULTY_LABELS: Record<Lesson["difficulty"], string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};
export const difficultyLabel = (difficulty: Lesson["difficulty"]) => DIFFICULTY_LABELS[difficulty];

/** The lesson's Field Manual and activities, named and ordered as its tabs are. */
export function moduleActivities(module: LearningModule): Activity[] {
  return workspaceTabs(module).map((tab) => ({ label: tab.label, href: tab.path }));
}

export type DestinationSources = {
  index: GraphIndex;
  modules: readonly LearningModule[];
  labs: Readonly<Record<string, { id: string; title: string; summary: string; lessonSlug: string }>>;
  concepts: readonly { id: string; title: string }[];
  definitions: Readonly<Record<string, string>>;
};

/**
 * Resolves every mission and lab node, in trail order (a lab right after its
 * lesson). A node whose content is missing is left out; graph validation
 * (atlas.test.ts) already rejects that for the real registry.
 */
export function resolveDestinations(sources: DestinationSources): Destination[] {
  const modules = new Map(sources.modules.map((module, index) => [module.lesson.slug, { module, trailNumber: index + 1 }]));
  const labs = new Map(Object.values(sources.labs).map((lab) => [lab.id, lab]));
  const conceptTitle = new Map(sources.concepts.map((concept) => [concept.id, concept.title]));

  const conceptsFor = (nodeId: string): ConceptRef[] =>
    incomingEdges(sources.index, nodeId)
      .filter((edge) => edge.relationship === "applied-in")
      .map((edge) => sources.index.nodesById.get(edge.from))
      .filter((node): node is Extract<AtlasNode, { kind: "concept" }> => node?.kind === "concept")
      .map((node) => ({ id: node.conceptId, title: conceptTitle.get(node.conceptId) ?? node.conceptId, definition: Object.hasOwn(sources.definitions, node.conceptId) ? sources.definitions[node.conceptId] : undefined }));

  const destinations: Destination[] = [];
  for (const node of sources.index.graph.nodes) {
    if (node.kind === "concept") continue;
    const entry = modules.get(node.lessonSlug);
    if (!entry) continue;
    const { module, trailNumber } = entry;
    const shared = { nodeId: node.id, territoryId: node.territoryId, lessonSlug: node.lessonSlug, trailNumber, concepts: conceptsFor(node.id) };
    if (node.kind === "mission") {
      const { lesson } = module;
      destinations.push({
        ...shared,
        kind: "mission",
        title: lesson.title,
        summary: lesson.summary,
        href: getLessonPath(lesson.slug),
        category: lesson.category,
        difficulty: lesson.difficulty,
        estimatedMinutes: lesson.estimatedMinutes,
        objectives: lesson.learningObjectives,
        activities: moduleActivities(module),
      });
    } else {
      const lab = labs.get(node.labId);
      if (!lab) continue;
      destinations.push({
        ...shared,
        kind: "lab",
        labId: lab.id,
        title: lab.title,
        summary: lab.summary,
        href: `${getLessonPath(lab.lessonSlug)}/lab`,
        lessonTitle: module.lesson.title,
      });
    }
  }
  const kindOrder = { mission: 0, lab: 1 } as const;
  return destinations.sort((a, b) => a.trailNumber - b.trailNumber || kindOrder[a.kind] - kindOrder[b.kind]);
}

export const destinations: readonly Destination[] = resolveDestinations({
  index: atlasIndex,
  modules: learningPath,
  labs: labsByLesson,
  concepts,
  definitions: conceptDefinitions,
});

export const destinationsById: ReadonlyMap<string, Destination> = new Map(destinations.map((d) => [d.nodeId, d]));

export function destinationsIn(territoryId: TerritoryId, list: readonly Destination[] = destinations): Destination[] {
  return list.filter((destination) => destination.territoryId === territoryId);
}

/** Where a destination is shown: its territory, with it selected. */
export function destinationPath(destination: Pick<Destination, "nodeId" | "territoryId">): string {
  return `${territoryPath(destination.territoryId)}?${new URLSearchParams({ destination: destination.nodeId })}`;
}

export const territoryPath = (territoryId: TerritoryId) => `/atlas/territories/${territoryId}`;
export const DIRECTORY_PATH = "/atlas/directory";

/** How each relationship reads from the destination being shown. */
const RELATIONSHIP_LABELS: Record<Relationship, { outgoing: string; incoming: string }> = {
  "recommended-prerequisite": { outgoing: "Prepares for", incoming: "Builds on" },
  extends: { outgoing: "Extended by", incoming: "Extends" },
  related: { outgoing: "Related", incoming: "Related" },
  contrasts: { outgoing: "Contrasts with", incoming: "Contrasts with" },
  mitigates: { outgoing: "Mitigates", incoming: "Mitigated by" },
  "applied-in": { outgoing: "Applied in", incoming: "Applies" },
};

export type RelationshipLink = { label: string; explanation: string; destination: Destination };

/**
 * Relationships from one destination to other destinations, for the
 * briefing. Concept edges are shown as concepts instead. The order is
 * stable: by label, then trail order.
 */
export function relationshipLinks(nodeId: string, index: GraphIndex = atlasIndex, byId: ReadonlyMap<string, Destination> = destinationsById): RelationshipLink[] {
  const links: RelationshipLink[] = [];
  for (const edge of outgoingEdges(index, nodeId)) {
    const destination = byId.get(edge.to);
    if (destination) links.push({ label: RELATIONSHIP_LABELS[edge.relationship].outgoing, explanation: edge.explanation, destination });
  }
  for (const edge of incomingEdges(index, nodeId)) {
    const destination = byId.get(edge.from);
    if (destination) links.push({ label: RELATIONSHIP_LABELS[edge.relationship].incoming, explanation: edge.explanation, destination });
  }
  const seen = new Set<string>();
  return links
    .sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0) || a.destination.trailNumber - b.destination.trailNumber || (a.destination.kind < b.destination.kind ? 1 : -1))
    .filter((link) => {
      const key = `${link.label}|${link.destination.nodeId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export const territoryTitle = (territoryId: TerritoryId) => territoriesById.get(territoryId)?.title ?? territoryId;
export { TERRITORY_IDS };
