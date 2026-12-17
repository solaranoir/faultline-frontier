/**
 * The Frontier Schematic System's vocabulary (7.3, #85). Diagrams are
 * educational, not live telemetry: every edge is labelled, and failure,
 * retry and inactive edges differ by line pattern and label as well as
 * colour, so no meaning depends on colour alone.
 */

export type NodeKind =
  | "service"
  | "client"
  | "database"
  | "queue"
  | "worker"
  | "cache"
  | "breaker"
  | "state"
  | "decision"
  | "outcome";

export type EdgeKind = "normal" | "failure" | "retry" | "inactive";

export type Point = readonly [x: number, y: number];

export type SchematicNode = {
  id: string;
  /** Use "\n" for a second line. */
  label: string;
  kind: NodeKind;
  /** Centre of the node. */
  x: number;
  y: number;
  width?: number;
};

export type SchematicEdge = {
  from: string;
  to: string;
  /** Every edge says what it is: a guard, a message, a branch. */
  label: string;
  kind: EdgeKind;
  /** Corner points for an orthogonal route, in order from `from` to `to`. */
  via?: readonly Point[];
  /** Where the label sits, when the route's midpoint is crowded. */
  labelAt?: Point;
};

/** A labelled box drawn around nodes, such as a service or network boundary. */
export type SchematicBoundary = {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SchematicSpec = {
  /** Visible title, also the SVG's accessible name. */
  title: string;
  /** Prose equivalent of everything the diagram shows. */
  description: string;
  width: number;
  height: number;
  nodes: readonly SchematicNode[];
  edges: readonly SchematicEdge[];
  boundaries?: readonly SchematicBoundary[];
};

export type SequenceMessage = {
  from: string;
  to: string;
  label: string;
  kind: EdgeKind;
};

export type SequenceSpec = {
  title: string;
  description: string;
  participants: readonly { id: string; label: string; kind: NodeKind }[];
  /** In order: sequence diagrams show order, not elapsed time. */
  messages: readonly SequenceMessage[];
};

export const NODE_HEIGHT = 48;
export const NODE_WIDTH = 140;

/** Line pattern per edge kind; colour only reinforces it. */
export const EDGE_STYLE: Record<EdgeKind, { dash?: string; className: string; markerClassName: string }> = {
  normal: { className: "stroke-ff-text", markerClassName: "fill-ff-text" },
  failure: { dash: "7 5", className: "stroke-ff-danger", markerClassName: "fill-ff-danger" },
  retry: { dash: "2 4 8 4", className: "stroke-ff-accent", markerClassName: "fill-ff-accent" },
  inactive: { dash: "1.5 4", className: "stroke-ff-muted", markerClassName: "fill-ff-muted" },
};

export const LABEL_FONT = 11;

/**
 * The smallest a diagram's text may render, in CSS px. Every diagram's
 * smallest text is LABEL_FONT, so a diagram stops shrinking once that text
 * would fall below this size, and scrolls inside its own box instead (#85,
 * P3-04-09). At 9 px, an 11 px label renders at no less than 82% scale.
 */
export const MIN_TEXT_PX = 9;

/** The narrowest an SVG of this viewBox width may render: at least `floor` px. */
export const readableMinWidth = (viewBoxWidth: number, floor = 480) =>
  Math.max(floor, Math.ceil((viewBoxWidth * MIN_TEXT_PX) / LABEL_FONT));

/** The width of an edge label's background, estimated from its length. */
export const edgeLabelWidth = (text: string) => text.length * LABEL_FONT * 0.58 + 10;

/** Inactive edges always say so in words. */
export const edgeLabel = (edge: { label: string; kind: EdgeKind }) =>
  edge.kind === "inactive" && !/inactive/i.test(edge.label) ? `${edge.label} (inactive)` : edge.label;

/**
 * Checks a schematic before it can be published: unique node ids, edges that
 * reference real nodes, and no unlabelled edge. Returns the problems found.
 */
export function validateSchematic(spec: SchematicSpec): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const node of spec.nodes) {
    if (ids.has(node.id)) problems.push(`duplicate node id "${node.id}"`);
    ids.add(node.id);
  }
  spec.edges.forEach((edge, index) => {
    for (const end of [edge.from, edge.to]) if (!ids.has(end)) problems.push(`edge ${index} references unknown node "${end}"`);
    if (!edge.label.trim()) problems.push(`edge ${index} has no label`);
  });
  if (!spec.title.trim()) problems.push("no title");
  if (!spec.description.trim()) problems.push("no description");
  return problems;
}

export function validateSequence(spec: SequenceSpec): string[] {
  const problems: string[] = [];
  const ids = new Set(spec.participants.map((participant) => participant.id));
  if (ids.size !== spec.participants.length) problems.push("duplicate participant id");
  spec.messages.forEach((message, index) => {
    for (const end of [message.from, message.to]) if (!ids.has(end)) problems.push(`message ${index + 1} references unknown participant "${end}"`);
    if (!message.label.trim()) problems.push(`message ${index + 1} has no label`);
  });
  if (!spec.title.trim()) problems.push("no title");
  if (!spec.description.trim()) problems.push("no description");
  return problems;
}

/**
 * A timeline separates what happened from what a component knows or believes
 * (#85). Columns are moments in order; a moment's label may give a time, but
 * spacing stays uniform.
 */
export type TimelineMarkKind = "event" | "observation";

export type TimelineSpec = {
  title: string;
  description: string;
  lanes: readonly { id: string; label: string }[];
  moments: readonly string[];
  marks: readonly {
    lane: string;
    /** Index into `moments`. */
    at: number;
    /** Use "\n" for a second line. */
    label: string;
    kind: TimelineMarkKind;
  }[];
};

export function validateTimeline(spec: TimelineSpec): string[] {
  const problems: string[] = [];
  const lanes = new Set(spec.lanes.map((lane) => lane.id));
  if (lanes.size !== spec.lanes.length) problems.push("duplicate lane id");
  const cells = new Set<string>();
  spec.marks.forEach((mark, index) => {
    if (!lanes.has(mark.lane)) problems.push(`mark ${index} references unknown lane "${mark.lane}"`);
    if (!Number.isInteger(mark.at) || mark.at < 0 || mark.at >= spec.moments.length) problems.push(`mark ${index} is outside the moments`);
    if (!mark.label.trim()) problems.push(`mark ${index} has no label`);
    const cell = `${mark.lane}@${mark.at}`;
    if (cells.has(cell)) problems.push(`two marks share ${cell}`);
    cells.add(cell);
  });
  if (!spec.title.trim()) problems.push("no title");
  if (!spec.description.trim()) problems.push("no description");
  return problems;
}

/**
 * A ring (issue 249): nodes at angles on a circle (0 = top, clockwise), with
 * labelled arcs. Used for consistent hashing, where each key belongs to the
 * first node clockwise from its own hash.
 */
export type RingSpec = {
  title: string;
  description: string;
  nodes: readonly { id: string; label: string; angle: number; joining?: boolean }[];
  /** Clockwise from `from` to `to`, in degrees. */
  arcs: readonly { from: number; to: number; label: string; kind: "moved" | "owned" }[];
  /** Short lines shown beside the ring, such as the numbers it stands for. */
  notes?: readonly string[];
};

export function validateRing(spec: RingSpec): string[] {
  const problems: string[] = [];
  const ids = new Set(spec.nodes.map((node) => node.id));
  if (ids.size !== spec.nodes.length) problems.push("duplicate node id");
  if (spec.nodes.length < 2) problems.push("a ring needs at least two nodes");
  spec.nodes.forEach((node) => {
    if (!(node.angle >= 0 && node.angle < 360)) problems.push(`node "${node.id}" angle outside 0–360`);
  });
  spec.arcs.forEach((arc, index) => {
    if (!arc.label.trim()) problems.push(`arc ${index} has no label`);
    if (arc.from === arc.to) problems.push(`arc ${index} is empty`);
  });
  if (!spec.title.trim()) problems.push("no title");
  if (!spec.description.trim()) problems.push("no description");
  return problems;
}
