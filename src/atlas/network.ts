import { atlasIndex } from "../content/atlas";
import { incomingEdges, outgoingEdges, type GraphIndex } from "../content/atlas/graph";
import { RELATIONSHIPS, SYMMETRIC, type AtlasEdge, type AtlasNode, type Relationship } from "../content/atlas/schemas";
import { concepts } from "../content/concepts";
import { labsByLesson } from "../content/labs";
import { learningModules } from "../content/registry";

/**
 * The Engineering Network (7.5, #111): the curriculum graph around one
 * node, as pure functions.
 *
 * - Traversal: breadth-first from the focus, one hop by default and two at
 *   most, over adjacency sorted by id, so shuffled input gives the same
 *   result.
 * - Budget: at most 40 nodes and 80 edges. Nearer nodes win; edges touching
 *   the focus win. Anything cut is counted, and the full list of the focus's
 *   own relationships is always available as text.
 * - Layout: radial rings, deterministic, no simulation. Ring 2 nodes sit
 *   near the ring 1 node that reached them; labels wrap and, where two would
 *   overlap, the later one moves outward.
 */

export const MAX_NODES = 40;
export const MAX_EDGES = 80;
export type Depth = 1 | 2;

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export type NetworkOptions = {
  depth: Depth;
  /** Only follow and show these relationships; all when undefined. */
  relationship?: Relationship;
  maxNodes?: number;
  maxEdges?: number;
};

export type NetworkView = {
  focus: string;
  /** Ring 0 is the focus; ring n holds nodes n hops away, sorted. Only kept nodes. */
  rings: string[][];
  /** The node that first reached each ring-1+ node (for layout). */
  parent: ReadonlyMap<string, string>;
  edges: AtlasEdge[];
  truncated: { nodes: number; edges: number } | undefined;
};

function adjacent(index: GraphIndex, id: string, relationship?: Relationship): { edge: AtlasEdge; other: string }[] {
  const keep = (edge: AtlasEdge) => !relationship || edge.relationship === relationship;
  return [
    ...outgoingEdges(index, id).filter(keep).map((edge) => ({ edge, other: edge.to })),
    ...incomingEdges(index, id).filter(keep).map((edge) => ({ edge, other: edge.from })),
  ].sort((a, b) => cmp(a.other, b.other) || cmp(a.edge.id, b.edge.id));
}

/** The neighbourhood of `focus`, within the budget. Undefined for an unknown node. */
export function networkView(index: GraphIndex, focus: string, options: NetworkOptions): NetworkView | undefined {
  if (!index.nodesById.has(focus)) return undefined;
  const maxNodes = options.maxNodes ?? MAX_NODES;
  const maxEdges = options.maxEdges ?? MAX_EDGES;

  const seen = new Set([focus]);
  const parent = new Map<string, string>();
  const rings: string[][] = [[focus]];
  for (let hop = 0; hop < options.depth; hop++) {
    const next = new Set<string>();
    for (const id of rings[hop]) {
      for (const { other } of adjacent(index, id, options.relationship)) {
        if (seen.has(other) || next.has(other)) continue;
        next.add(other);
        parent.set(other, id);
      }
    }
    if (next.size === 0) break;
    const ring = [...next].sort(cmp);
    ring.forEach((id) => seen.add(id));
    rings.push(ring);
  }

  const reached = rings.flat().length;
  // Keep nodes ring by ring until the budget runs out.
  const kept = new Set<string>();
  const keptRings = rings.map((ring) => ring.filter((id) => (kept.size < maxNodes ? (kept.add(id), true) : false))).filter((ring) => ring.length > 0);

  const candidates = index.graph.edges
    .filter((edge) => kept.has(edge.from) && kept.has(edge.to))
    .filter((edge) => !options.relationship || edge.relationship === options.relationship);
  const touchesFocus = (edge: AtlasEdge) => edge.from === focus || edge.to === focus;
  const ordered = [...candidates].sort((a, b) => Number(touchesFocus(b)) - Number(touchesFocus(a)) || cmp(a.id, b.id));
  const edges = ordered.slice(0, maxEdges).sort((a, b) => cmp(a.id, b.id));

  const cutNodes = reached - kept.size;
  const cutEdges = candidates.length - edges.length + uncountedEdges(index, seen, kept, options.relationship);
  return {
    focus,
    rings: keptRings,
    parent,
    edges,
    truncated: cutNodes > 0 || cutEdges > 0 ? { nodes: cutNodes, edges: cutEdges } : undefined,
  };
}

/** Edges inside the reached neighbourhood that were lost because a node was cut. */
function uncountedEdges(index: GraphIndex, reached: Set<string>, kept: Set<string>, relationship?: Relationship): number {
  return index.graph.edges.filter(
    (edge) =>
      reached.has(edge.from) &&
      reached.has(edge.to) &&
      !(kept.has(edge.from) && kept.has(edge.to)) &&
      (!relationship || edge.relationship === relationship)
  ).length;
}

/** All of a node's own relationships, for the full text list. */
export function directRelationships(index: GraphIndex, id: string, relationship?: Relationship): AtlasEdge[] {
  return adjacent(index, id, relationship).map(({ edge }) => edge);
}

// --- Names -------------------------------------------------------------------

const conceptTitles = new Map<string, string>(concepts.map((concept) => [concept.id, concept.title]));
const labTitles = new Map(Object.values(labsByLesson).map((lab) => [lab.id, lab.title]));

export function nodeTitle(node: AtlasNode): string {
  if (node.kind === "concept") return conceptTitles.get(node.conceptId) ?? node.conceptId;
  if (node.kind === "lab") return labTitles.get(node.labId) ?? node.labId;
  return Object.hasOwn(learningModules, node.lessonSlug) ? learningModules[node.lessonSlug].lesson.title : node.lessonSlug;
}

export const KIND_LABEL: Record<AtlasNode["kind"], string> = { concept: "Concept", mission: "Mission", lab: "Lab" };

/** How each relationship reads, from source to target. Symmetric ones read the same both ways. */
export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  "recommended-prerequisite": "prepares for",
  extends: "is extended by",
  related: "is related to",
  contrasts: "contrasts with",
  mitigates: "mitigates",
  "applied-in": "is applied in",
};

export const RELATIONSHIP_NAMES: Record<Relationship, string> = {
  "recommended-prerequisite": "Prerequisite",
  extends: "Extends",
  related: "Related",
  contrasts: "Contrasts",
  mitigates: "Mitigates",
  "applied-in": "Applied in",
};

export const isDirectional = (relationship: Relationship) => !SYMMETRIC.has(relationship);
export const isRelationship = (value: string): value is Relationship => (RELATIONSHIPS as readonly string[]).includes(value);

// --- Layout ------------------------------------------------------------------

export const NETWORK_SIZE = 640;
const PADDING = 12;
const CENTER = NETWORK_SIZE / 2;
const RING_RADIUS = [0, 150, 270];
/** Characters per label line, and lines before an ellipsis. */
const LINE_CHARS = 16;
const MAX_LINES = 3;
const CHAR_WIDTH = 5.6;
const LINE_HEIGHT = 12;

export type LaidOutNode = { id: string; ring: number; x: number; y: number; angle: number; label: { lines: string[]; x: number; y: number; anchor: "start" | "middle" | "end" } };

/** Wraps a title at word boundaries; long titles end in an ellipsis. */
export function wrapLabel(title: string, lineChars = LINE_CHARS, maxLines = MAX_LINES): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of title.split(/\s+/)) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= lineChars) line = `${line} ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[,:;]$/, "")}…`;
  return kept;
}

type Box = { x1: number; y1: number; x2: number; y2: number };
const overlaps = (a: Box, b: Box) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

function labelBox(lines: string[], x: number, y: number, anchor: "start" | "middle" | "end"): Box {
  const width = Math.max(...lines.map((line) => line.length)) * CHAR_WIDTH;
  const height = lines.length * LINE_HEIGHT;
  const x1 = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
  return { x1, y1: y - LINE_HEIGHT + 2, x2: x1 + width, y2: y - LINE_HEIGHT + 2 + height };
}

/**
 * Positions every kept node on its ring, then places its label outward
 * from the centre. Ring 1 is spread evenly from the top in id order; ring 2
 * follows the angles of the ring 1 nodes that reached it. A label that would
 * overlap an earlier one moves outward until it doesn't (a few tries).
 */
export function layoutNetwork(view: NetworkView, title: (id: string) => string): LaidOutNode[] {
  const angle = new Map<string, number>([[view.focus, -Math.PI / 2]]);
  view.rings.forEach((ring, r) => {
    if (r === 0) return;
    const ordered =
      r === 1
        ? ring
        : [...ring].sort((a, b) => (angle.get(view.parent.get(a) ?? "") ?? 0) - (angle.get(view.parent.get(b) ?? "") ?? 0) || cmp(a, b));
    const offset = r === 1 ? 0 : Math.PI / Math.max(ring.length, 1);
    ordered.forEach((id, i) => angle.set(id, -Math.PI / 2 + offset + (2 * Math.PI * i) / ordered.length));
  });

  const placed: Box[] = [];
  const nodes: LaidOutNode[] = [];
  view.rings.forEach((ring, r) => {
    for (const id of ring) {
      const a = angle.get(id) ?? 0;
      const radius = RING_RADIUS[r] ?? RING_RADIUS[RING_RADIUS.length - 1];
      const x = CENTER + radius * Math.cos(a);
      const y = CENTER + radius * Math.sin(a);
      const lines = wrapLabel(title(id));
      const cos = Math.cos(a);
      const anchor: "start" | "middle" | "end" = r === 0 || Math.abs(cos) < 0.35 ? "middle" : cos > 0 ? "start" : "end";
      let push = r === 0 ? 22 : 14;
      let lx = 0;
      let ly = 0;
      let box: Box = { x1: 0, y1: 0, x2: 0, y2: 0 };
      for (let attempt = 0; attempt < 6; attempt++) {
        lx = r === 0 ? x : x + (push + 2) * cos;
        ly = r === 0 ? y + push + 6 : y + push * Math.sin(a) + (anchor === "middle" ? (Math.sin(a) > 0 ? 8 : -(lines.length - 1) * LINE_HEIGHT - 2) : 4 - ((lines.length - 1) * LINE_HEIGHT) / 2);
        box = labelBox(lines, lx, ly, anchor);
        if (!placed.some((other) => overlaps(box, other))) break;
        push += LINE_HEIGHT;
      }
      placed.push(box);
      nodes.push({ id, ring: r, x, y, angle: a, label: { lines, x: lx, y: ly, anchor } });
    }
  });
  return nodes;
}

export const NETWORK_PATH = "/atlas/network";

/** `/atlas/network?focus=…`, with depth and relationship only when they differ from the defaults. */
export function networkPath(focus: string, depth: Depth = 1, relationship?: Relationship): string {
  const params = new URLSearchParams({ focus });
  if (depth !== 1) params.set("depth", String(depth));
  if (relationship) params.set("relationship", relationship);
  return `${NETWORK_PATH}?${params}`;
}

/** The drawing's viewBox: every node and label, plus padding, never smaller than the rings. */
export function networkViewBox(nodes: readonly LaidOutNode[]): [number, number, number, number] {
  let [x1, y1, x2, y2] = [0, 0, NETWORK_SIZE, NETWORK_SIZE];
  for (const node of nodes) {
    const box = labelBox(node.label.lines, node.label.x, node.label.y, node.label.anchor);
    x1 = Math.min(x1, box.x1, node.x - 14);
    y1 = Math.min(y1, box.y1, node.y - 14);
    x2 = Math.max(x2, box.x2, node.x + 14);
    y2 = Math.max(y2, box.y2, node.y + 14);
  }
  const round = (value: number) => Math.round(value);
  return [round(x1 - PADDING), round(y1 - PADDING), round(x2 - x1 + 2 * PADDING), round(y2 - y1 + 2 * PADDING)];
}

/** The real graph's network, for the page. */
export const atlasNetwork = (focus: string, options: NetworkOptions) => networkView(atlasIndex, focus, options);
