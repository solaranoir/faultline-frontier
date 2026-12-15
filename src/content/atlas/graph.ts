import type { ModuleConcepts } from "../concept-map";
import type { EditorialEdge } from "./editorial-edges";
import {
  GraphSchema,
  SYMMETRIC,
  type AtlasEdge,
  type AtlasGraph,
  type AtlasNode,
  type Relationship,
} from "./schemas";
import type { TerritoryId } from "./territories";

/**
 * The curriculum graph (7.5, #88): pure builders, validation, indexes and
 * traversal. Nothing here reads progress or storage. Content comes in as
 * arguments so tests can feed invalid graphs; data.ts wires the real
 * registries.
 */

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export const missionNodeId = (slug: string) => `mission:${slug}`;
export const labNodeId = (labId: string) => `lab:${labId}`;
export const conceptNodeId = (conceptId: string) => `concept:${conceptId}`;

/** Stable edge id. Symmetric pairs are put in canonical order first. */
export function edgeId(relationship: Relationship, from: string, to: string): string {
  if (SYMMETRIC.has(relationship)) {
    const [a, b] = [from, to].sort(cmp);
    return `${relationship}:${a}--${b}`;
  }
  return `${relationship}:${from}->${to}`;
}

/** Puts a symmetric edge's endpoints in canonical order; leaves directed edges alone. */
export function canonicalEdge<T extends { from: string; to: string; relationship: Relationship }>(edge: T): T {
  if (!SYMMETRIC.has(edge.relationship) || cmp(edge.from, edge.to) <= 0) return edge;
  return { ...edge, from: edge.to, to: edge.from };
}

export type GraphSources = {
  /** Lessons in trail order. `prerequisites` holds titles, as lessons author them. */
  lessons: readonly { slug: string; title: string; prerequisites: readonly string[] }[];
  labs: readonly { id: string; title: string; lessonSlug: string }[];
  concepts: readonly { id: string; title: string; territory: string }[];
  conceptMap: Readonly<Record<string, ModuleConcepts>>;
  territoryForLesson: (slug: string) => TerritoryId | undefined;
  editorialEdges: readonly EditorialEdge[];
};

/**
 * Builds nodes for every lesson, lab and concept, and edges from three
 * sources: lesson prerequisites, the concept map, and the editorial list.
 * It doesn't validate; a lesson without a territory is left out here and
 * reported by `validateGraph`.
 */
export function buildGraph(sources: GraphSources): AtlasGraph {
  const nodes: AtlasNode[] = [];
  const edges: AtlasEdge[] = [];

  for (const concept of sources.concepts) {
    const territoryId = concept.territory === "cross-territory" ? null : (concept.territory as TerritoryId);
    nodes.push({ kind: "concept", id: conceptNodeId(concept.id), conceptId: concept.id, territoryId });
  }

  const territoryBySlug = new Map<string, TerritoryId>();
  for (const lesson of sources.lessons) {
    const territoryId = sources.territoryForLesson(lesson.slug);
    if (!territoryId) continue;
    territoryBySlug.set(lesson.slug, territoryId);
    nodes.push({ kind: "mission", id: missionNodeId(lesson.slug), lessonSlug: lesson.slug, territoryId });
  }

  for (const lab of sources.labs) {
    const territoryId = territoryBySlug.get(lab.lessonSlug);
    if (!territoryId) continue;
    nodes.push({ kind: "lab", id: labNodeId(lab.id), labId: lab.id, lessonSlug: lab.lessonSlug, territoryId });
  }

  const conceptTitle = new Map(sources.concepts.map((concept) => [concept.id, concept.title]));
  const slugByTitle = new Map(sources.lessons.map((lesson) => [lesson.title, lesson.slug]));
  const titleBySlug = new Map(sources.lessons.map((lesson) => [lesson.slug, lesson.title]));

  // Lesson prerequisites name other lessons by title; entries such as
  // "Python 3.11+" aren't lessons and make no edge.
  for (const lesson of sources.lessons) {
    for (const title of lesson.prerequisites) {
      const foundation = slugByTitle.get(title);
      if (!foundation) continue;
      const from = missionNodeId(foundation);
      const to = missionNodeId(lesson.slug);
      edges.push({
        id: edgeId("recommended-prerequisite", from, to),
        from,
        to,
        relationship: "recommended-prerequisite",
        explanation: `${lesson.title} lists ${title} as a prerequisite.`,
        evidence: [lesson.slug],
        source: "lesson-prerequisite",
      });
    }
  }

  // The concept map's primary concepts for each lesson, and the concepts its lab's goals exercise.
  for (const lesson of sources.lessons) {
    const map = sources.conceptMap[lesson.slug];
    if (!map) continue;
    for (const conceptId of map.lesson) {
      const from = conceptNodeId(conceptId);
      const to = missionNodeId(lesson.slug);
      edges.push({
        id: edgeId("applied-in", from, to),
        from,
        to,
        relationship: "applied-in",
        explanation: `${conceptTitle.get(conceptId) ?? conceptId} is a primary concept of ${lesson.title}.`,
        evidence: [lesson.slug],
        source: "concept-map",
      });
    }
  }
  for (const lab of sources.labs) {
    const goals = sources.conceptMap[lab.lessonSlug]?.goals ?? {};
    const exercised = [...new Set(Object.values(goals).flat())].sort(cmp);
    for (const conceptId of exercised) {
      const from = conceptNodeId(conceptId);
      const to = labNodeId(lab.id);
      edges.push({
        id: edgeId("applied-in", from, to),
        from,
        to,
        relationship: "applied-in",
        explanation: `The goals of the ${lab.title} lab, on ${titleBySlug.get(lab.lessonSlug) ?? lab.lessonSlug}, exercise ${conceptTitle.get(conceptId) ?? conceptId}.`,
        evidence: [lab.lessonSlug],
        source: "concept-map",
      });
    }
  }

  for (const edge of sources.editorialEdges) {
    const { from, to } = canonicalEdge(edge);
    edges.push({
      id: edgeId(edge.relationship, from, to),
      from,
      to,
      relationship: edge.relationship,
      explanation: edge.explanation,
      evidence: [...edge.evidence],
      source: "editorial",
    });
  }

  return { nodes, edges };
}

export type GraphReferences = {
  lessons: ReadonlySet<string>;
  /** Lab id to the lesson slug it belongs to, from `labsByLesson`. */
  labs: ReadonlyMap<string, string>;
  concepts: ReadonlySet<string>;
};

/** Which node kinds each relationship may connect, as [from, to]. */
const ENDPOINT_KINDS: Record<Relationship, readonly [readonly AtlasNode["kind"][], readonly AtlasNode["kind"][]]> = {
  "recommended-prerequisite": [["mission"], ["mission"]],
  extends: [["concept", "mission"], ["concept", "mission"]],
  related: [["concept", "mission", "lab"], ["concept", "mission", "lab"]],
  contrasts: [["concept", "mission", "lab"], ["concept", "mission", "lab"]],
  mitigates: [["concept"], ["concept", "mission", "lab"]],
  "applied-in": [["concept"], ["mission", "lab"]],
};

function nodeRef(node: AtlasNode): string {
  return node.kind === "concept" ? node.conceptId : node.kind === "mission" ? node.lessonSlug : node.labId;
}

/**
 * Checks a graph against the registries. Returns every problem found, so an
 * empty list means valid. Rejects bad shapes, duplicate or unstable ids,
 * missing references, lessons or labs without exactly one node, self-loops,
 * dangling endpoints, wrong endpoint kinds, duplicate or equivalent edges,
 * symmetric pairs out of order, unknown evidence, and prerequisite cycles.
 * Cycles through other relationships are allowed.
 */
export function validateGraph(graph: AtlasGraph, refs: GraphReferences): string[] {
  const parsed = GraphSchema.safeParse(graph);
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => `schema: ${issue.path.join(".")}: ${issue.message}`);
  }

  const errors: string[] = [];
  const byId = new Map<string, AtlasNode>();
  const missions = new Map<string, number>();
  const labs = new Map<string, number>();
  const missionTerritory = new Map<string, TerritoryId>();

  for (const node of graph.nodes) {
    if (byId.has(node.id)) errors.push(`duplicate node id ${node.id}`);
    byId.set(node.id, node);
    if (node.id !== `${node.kind}:${nodeRef(node)}`) errors.push(`node id ${node.id} doesn't match its reference`);
    if (node.kind === "concept" && !refs.concepts.has(node.conceptId)) errors.push(`unknown concept ${node.conceptId}`);
    if (node.kind === "mission") {
      if (!refs.lessons.has(node.lessonSlug)) errors.push(`unknown lesson ${node.lessonSlug}`);
      missions.set(node.lessonSlug, (missions.get(node.lessonSlug) ?? 0) + 1);
      missionTerritory.set(node.lessonSlug, node.territoryId);
    }
    if (node.kind === "lab") {
      const lesson = refs.labs.get(node.labId);
      if (lesson === undefined) errors.push(`unknown lab ${node.labId}`);
      else if (lesson !== node.lessonSlug) errors.push(`lab ${node.labId} belongs to ${lesson}, not ${node.lessonSlug}`);
      labs.set(node.labId, (labs.get(node.labId) ?? 0) + 1);
    }
  }

  for (const slug of refs.lessons) {
    const count = missions.get(slug) ?? 0;
    if (count !== 1) errors.push(`lesson ${slug} has ${count} mission nodes, expected 1`);
  }
  for (const labId of refs.labs.keys()) {
    const count = labs.get(labId) ?? 0;
    if (count !== 1) errors.push(`lab ${labId} has ${count} lab nodes, expected 1`);
  }
  for (const node of graph.nodes) {
    if (node.kind !== "lab") continue;
    const territory = missionTerritory.get(node.lessonSlug);
    if (territory && territory !== node.territoryId) {
      errors.push(`lab ${node.labId} is in ${node.territoryId} but its lesson is in ${territory}`);
    }
  }

  const edgeIds = new Set<string>();
  const equivalent = new Set<string>();
  const prerequisites = new Map<string, string[]>();

  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) errors.push(`duplicate edge id ${edge.id}`);
    edgeIds.add(edge.id);
    if (edge.id !== edgeId(edge.relationship, edge.from, edge.to)) errors.push(`edge id ${edge.id} isn't canonical`);

    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from) errors.push(`edge ${edge.id}: unknown node ${edge.from}`);
    if (!to) errors.push(`edge ${edge.id}: unknown node ${edge.to}`);
    if (edge.from === edge.to) errors.push(`edge ${edge.id} is a self-loop`);
    if (from && to) {
      const [fromKinds, toKinds] = ENDPOINT_KINDS[edge.relationship];
      if (!fromKinds.includes(from.kind) || !toKinds.includes(to.kind)) {
        errors.push(`edge ${edge.id}: ${edge.relationship} can't connect ${from.kind} to ${to.kind}`);
      }
    }
    if (SYMMETRIC.has(edge.relationship) && cmp(edge.from, edge.to) > 0) {
      errors.push(`edge ${edge.id}: symmetric endpoints out of canonical order`);
    }

    const [a, b] = SYMMETRIC.has(edge.relationship) ? [edge.from, edge.to].sort(cmp) : [edge.from, edge.to];
    const key = `${edge.relationship}|${a}|${b}`;
    if (equivalent.has(key)) errors.push(`edge ${edge.id} repeats an existing relationship`);
    equivalent.add(key);

    if (new Set(edge.evidence).size !== edge.evidence.length) errors.push(`edge ${edge.id}: repeated evidence`);
    for (const slug of edge.evidence) {
      if (!refs.lessons.has(slug)) errors.push(`edge ${edge.id}: evidence ${slug} is not a lesson`);
    }

    if (edge.relationship === "recommended-prerequisite") {
      prerequisites.set(edge.from, [...(prerequisites.get(edge.from) ?? []), edge.to]);
    }
  }

  const cycle = findCycle(prerequisites);
  if (cycle) errors.push(`prerequisite cycle: ${cycle.join(" -> ")}`);

  return errors;
}

/** The first cycle in a directed graph, as a closed path, or null. Iterative, so deep chains can't overflow. */
export function findCycle(next: ReadonlyMap<string, readonly string[]>): string[] | null {
  const state = new Map<string, "visiting" | "done">();
  for (const start of [...next.keys()].sort(cmp)) {
    if (state.has(start)) continue;
    const path: string[] = [];
    const stack: { id: string; children: string[]; index: number }[] = [];
    const enter = (id: string) => {
      state.set(id, "visiting");
      path.push(id);
      stack.push({ id, children: [...(next.get(id) ?? [])].sort(cmp), index: 0 });
    };
    enter(start);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      if (frame.index >= frame.children.length) {
        state.set(frame.id, "done");
        path.pop();
        stack.pop();
        continue;
      }
      const child = frame.children[frame.index++];
      const seen = state.get(child);
      if (seen === "visiting") return [...path.slice(path.indexOf(child)), child];
      if (seen === undefined) enter(child);
    }
  }
  return null;
}

export type GraphIndex = {
  graph: AtlasGraph;
  nodesById: ReadonlyMap<string, AtlasNode>;
  /** Mission and lab node ids per territory, in graph order. Concepts aren't placed in territories. */
  destinationsByTerritory: ReadonlyMap<TerritoryId, readonly string[]>;
  missionByLesson: ReadonlyMap<string, string>;
  labByLabId: ReadonlyMap<string, string>;
  conceptByConceptId: ReadonlyMap<string, string>;
  /** Edges leaving / entering each node, sorted by relationship then the other endpoint. */
  outgoing: ReadonlyMap<string, readonly AtlasEdge[]>;
  incoming: ReadonlyMap<string, readonly AtlasEdge[]>;
};

const EMPTY: readonly AtlasEdge[] = [];

export function buildIndex(graph: AtlasGraph): GraphIndex {
  const nodesById = new Map<string, AtlasNode>();
  const destinationsByTerritory = new Map<TerritoryId, string[]>();
  const missionByLesson = new Map<string, string>();
  const labByLabId = new Map<string, string>();
  const conceptByConceptId = new Map<string, string>();
  const outgoing = new Map<string, AtlasEdge[]>();
  const incoming = new Map<string, AtlasEdge[]>();

  for (const node of graph.nodes) {
    nodesById.set(node.id, node);
    if (node.kind === "concept") conceptByConceptId.set(node.conceptId, node.id);
    else {
      if (node.kind === "mission") missionByLesson.set(node.lessonSlug, node.id);
      else labByLabId.set(node.labId, node.id);
      const list = destinationsByTerritory.get(node.territoryId) ?? [];
      list.push(node.id);
      destinationsByTerritory.set(node.territoryId, list);
    }
  }
  for (const edge of graph.edges) {
    outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]);
    incoming.set(edge.to, [...(incoming.get(edge.to) ?? []), edge]);
  }
  for (const [, list] of outgoing) list.sort((a, b) => cmp(a.relationship, b.relationship) || cmp(a.to, b.to));
  for (const [, list] of incoming) list.sort((a, b) => cmp(a.relationship, b.relationship) || cmp(a.from, b.from));

  return { graph, nodesById, destinationsByTerritory, missionByLesson, labByLabId, conceptByConceptId, outgoing, incoming };
}

export const outgoingEdges = (index: GraphIndex, nodeId: string) => index.outgoing.get(nodeId) ?? EMPTY;
export const incomingEdges = (index: GraphIndex, nodeId: string) => index.incoming.get(nodeId) ?? EMPTY;

/**
 * Nodes within `depth` hops of `focus`, ignoring direction, in breadth-first
 * order with each ring sorted by id; and the edges among them. A visited set
 * makes ordinary cycles safe. Budgets and truncation belong to the
 * Engineering Network (#111). An unknown focus gives an empty result.
 */
export function neighborhood(index: GraphIndex, focus: string, depth: number): { nodeIds: string[]; edges: AtlasEdge[] } {
  if (!index.nodesById.has(focus)) return { nodeIds: [], edges: [] };
  const seen = new Set<string>([focus]);
  const order = [focus];
  let ring = [focus];
  for (let hop = 0; hop < depth && ring.length > 0; hop++) {
    const nextRing = new Set<string>();
    for (const id of ring) {
      for (const edge of outgoingEdges(index, id)) if (!seen.has(edge.to)) nextRing.add(edge.to);
      for (const edge of incomingEdges(index, id)) if (!seen.has(edge.from)) nextRing.add(edge.from);
    }
    ring = [...nextRing].sort(cmp);
    for (const id of ring) {
      seen.add(id);
      order.push(id);
    }
  }
  const edges = index.graph.edges.filter((edge) => seen.has(edge.from) && seen.has(edge.to)).sort((a, b) => cmp(a.id, b.id));
  return { nodeIds: order, edges };
}
