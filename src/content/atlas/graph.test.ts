import { describe, expect, it } from "vitest";

import { buildIndex, canonicalEdge, edgeId, findCycle, neighborhood, validateGraph, type GraphReferences } from "./graph";
import { validatePlacements } from "./placements";
import { validateRoutes } from "./routes";
import { EdgeSchema, NodeSchema, PlacementSchema, RouteSchema, type AtlasEdge, type AtlasGraph, type Relationship } from "./schemas";

/** The validators reject each kind of bad input (P5-03-01 to P5-03-06, P5-03-10, P5-03-11). */

const refs: GraphReferences = {
  lessons: new Set(["alpha", "beta", "gamma"]),
  labs: new Map([["alpha-lab", "alpha"]]),
  concepts: new Set(["C-BR-01", "C-PF-01"]),
};

function edge(relationship: Relationship, from: string, to: string, evidence = ["alpha"]): AtlasEdge {
  return { id: edgeId(relationship, from, to), from, to, relationship, explanation: "Because.", evidence, source: "editorial" };
}

function graph(edges: AtlasEdge[] = []): AtlasGraph {
  return {
    nodes: [
      { kind: "concept", id: "concept:C-BR-01", conceptId: "C-BR-01", territoryId: "breaker-ridge" },
      { kind: "concept", id: "concept:C-PF-01", conceptId: "C-PF-01", territoryId: null },
      { kind: "mission", id: "mission:alpha", lessonSlug: "alpha", territoryId: "breaker-ridge" },
      { kind: "mission", id: "mission:beta", lessonSlug: "beta", territoryId: "phantom-flats" },
      { kind: "mission", id: "mission:gamma", lessonSlug: "gamma", territoryId: "phantom-flats" },
      { kind: "lab", id: "lab:alpha-lab", labId: "alpha-lab", lessonSlug: "alpha", territoryId: "breaker-ridge" },
    ],
    edges,
  };
}

describe("schemas", () => {
  it("reject an unknown node kind, a missing reference and an extra field", () => {
    expect(NodeSchema.safeParse({ kind: "quest", id: "quest:x", territoryId: "breaker-ridge" }).success).toBe(false);
    expect(NodeSchema.safeParse({ kind: "mission", id: "mission:x", territoryId: "breaker-ridge" }).success).toBe(false);
    expect(
      NodeSchema.safeParse({ kind: "mission", id: "mission:x", lessonSlug: "x", labId: "y", territoryId: "breaker-ridge" }).success
    ).toBe(false);
  });

  it("reject an unknown territory, and allow none only for a concept", () => {
    expect(NodeSchema.safeParse({ kind: "mission", id: "mission:x", lessonSlug: "x", territoryId: "atlantis" }).success).toBe(false);
    expect(NodeSchema.safeParse({ kind: "mission", id: "mission:x", lessonSlug: "x", territoryId: null }).success).toBe(false);
    expect(NodeSchema.safeParse({ kind: "concept", id: "concept:C-XT-01", conceptId: "C-XT-01", territoryId: null }).success).toBe(true);
  });

  it("reject an edge without evidence or explanation, or with an unknown relationship", () => {
    const good = edge("related", "concept:C-BR-01", "concept:C-PF-01");
    expect(EdgeSchema.safeParse(good).success).toBe(true);
    expect(EdgeSchema.safeParse({ ...good, evidence: [] }).success).toBe(false);
    expect(EdgeSchema.safeParse({ ...good, explanation: "  " }).success).toBe(false);
    expect(EdgeSchema.safeParse({ ...good, relationship: "inspires" }).success).toBe(false);
  });

  it("reject coordinates outside [0, 1]", () => {
    const placement = { nodeId: "mission:alpha", mapId: "breaker-ridge", x: 0.5, y: 0.5, labelAnchor: "right", minDetailLevel: "territory" };
    expect(PlacementSchema.safeParse(placement).success).toBe(true);
    expect(PlacementSchema.safeParse({ ...placement, x: 1.2 }).success).toBe(false);
    expect(PlacementSchema.safeParse({ ...placement, y: -0.1 }).success).toBe(false);
  });

  it("reject a route with no stops or a repeated stop", () => {
    const route = { id: "r", title: "R", objective: "O", rationale: "Why.", supplementaryLabs: [] };
    expect(RouteSchema.safeParse({ ...route, required: [] }).success).toBe(false);
    const step = { lessonSlug: "alpha", rationale: "Because." };
    expect(RouteSchema.safeParse({ ...route, required: [step, step] }).success).toBe(false);
  });
});

describe("validateGraph", () => {
  it("accepts a valid graph", () => {
    expect(validateGraph(graph([edge("applied-in", "concept:C-BR-01", "mission:alpha")]), refs)).toEqual([]);
  });

  it("rejects duplicate node ids and ids that don't match their reference", () => {
    const g = graph();
    g.nodes.push({ kind: "mission", id: "mission:alpha", lessonSlug: "alpha", territoryId: "breaker-ridge" });
    g.nodes.push({ kind: "mission", id: "mission:other", lessonSlug: "gamma", territoryId: "phantom-flats" });
    const errors = validateGraph(g, refs);
    expect(errors).toContain("duplicate node id mission:alpha");
    expect(errors).toContain("node id mission:other doesn't match its reference");
    expect(errors).toContain("lesson gamma has 2 mission nodes, expected 1");
  });

  it("rejects missing references: lesson, lab, concept", () => {
    const g = graph();
    g.nodes.push({ kind: "mission", id: "mission:delta", lessonSlug: "delta", territoryId: "signal-basin" });
    g.nodes.push({ kind: "lab", id: "lab:ghost", labId: "ghost", lessonSlug: "alpha", territoryId: "breaker-ridge" });
    g.nodes.push({ kind: "concept", id: "concept:C-XX-99", conceptId: "C-XX-99", territoryId: null });
    const errors = validateGraph(g, refs);
    expect(errors).toEqual(expect.arrayContaining(["unknown lesson delta", "unknown lab ghost", "unknown concept C-XX-99"]));
  });

  it("rejects a lesson with no mission and a lab in another territory from its lesson", () => {
    const g = graph();
    g.nodes = g.nodes.filter((node) => node.id !== "mission:gamma");
    const lab = g.nodes.find((node) => node.kind === "lab")!;
    lab.territoryId = "signal-basin";
    const errors = validateGraph(g, refs);
    expect(errors).toContain("lesson gamma has 0 mission nodes, expected 1");
    expect(errors).toContain("lab alpha-lab is in signal-basin but its lesson is in breaker-ridge");
  });

  it("rejects self-loops and dangling endpoints", () => {
    const errors = validateGraph(
      graph([edge("related", "concept:C-BR-01", "concept:C-BR-01"), edge("applied-in", "concept:C-BR-01", "mission:nowhere")]),
      refs
    );
    expect(errors).toContain("edge related:concept:C-BR-01--concept:C-BR-01 is a self-loop");
    expect(errors).toContain("edge applied-in:concept:C-BR-01->mission:nowhere: unknown node mission:nowhere");
  });

  it("rejects duplicate edges, and symmetric pairs stored twice or out of order", () => {
    const pair = edge("related", "concept:C-BR-01", "concept:C-PF-01");
    const reversed = { ...pair, from: pair.to, to: pair.from };
    const errors = validateGraph(graph([pair, pair, reversed]), refs);
    expect(errors).toContain(`duplicate edge id ${pair.id}`);
    expect(errors).toContain(`edge ${pair.id} repeats an existing relationship`);
    expect(errors).toContain(`edge ${pair.id}: symmetric endpoints out of canonical order`);
  });

  it("allows both directions of a directed relationship", () => {
    const errors = validateGraph(
      graph([edge("extends", "concept:C-BR-01", "concept:C-PF-01"), edge("extends", "concept:C-PF-01", "concept:C-BR-01")]),
      refs
    );
    expect(errors).toEqual([]);
  });

  it("rejects evidence that isn't a lesson, and repeated evidence", () => {
    const errors = validateGraph(
      graph([edge("applied-in", "concept:C-BR-01", "mission:alpha", ["alpha", "alpha"]), edge("applied-in", "concept:C-PF-01", "mission:beta", ["omega"])]),
      refs
    );
    expect(errors).toContain("edge applied-in:concept:C-BR-01->mission:alpha: repeated evidence");
    expect(errors).toContain("edge applied-in:concept:C-PF-01->mission:beta: evidence omega is not a lesson");
  });

  it("rejects relationships between the wrong kinds of node", () => {
    const errors = validateGraph(
      graph([edge("applied-in", "mission:alpha", "concept:C-BR-01"), edge("recommended-prerequisite", "concept:C-BR-01", "mission:beta")]),
      refs
    );
    expect(errors).toContain("edge applied-in:mission:alpha->concept:C-BR-01: applied-in can't connect mission to concept");
    expect(errors).toContain(
      "edge recommended-prerequisite:concept:C-BR-01->mission:beta: recommended-prerequisite can't connect concept to mission"
    );
  });

  it("rejects a prerequisite cycle and names it", () => {
    const errors = validateGraph(
      graph([
        edge("recommended-prerequisite", "mission:alpha", "mission:beta"),
        edge("recommended-prerequisite", "mission:beta", "mission:gamma"),
        edge("recommended-prerequisite", "mission:gamma", "mission:alpha"),
      ]),
      refs
    );
    expect(errors).toContain("prerequisite cycle: mission:alpha -> mission:beta -> mission:gamma -> mission:alpha");
  });

  it("allows cycles through other relationships", () => {
    const errors = validateGraph(
      graph([
        edge("related", "concept:C-BR-01", "concept:C-PF-01"),
        edge("applied-in", "concept:C-BR-01", "mission:alpha"),
        edge("applied-in", "concept:C-PF-01", "mission:alpha"),
        edge("recommended-prerequisite", "mission:alpha", "mission:beta"),
        edge("extends", "mission:beta", "mission:alpha"),
      ]),
      refs
    );
    expect(errors).toEqual([]);
  });
});

describe("findCycle", () => {
  it("handles a long chain without recursion and finds a back edge", () => {
    const chain = new Map(Array.from({ length: 10_000 }, (_, i) => [`n${i}`, [`n${i + 1}`]] as const));
    expect(findCycle(chain)).toBeNull();
    chain.set("n9999", ["n5000"]);
    expect(findCycle(chain)?.at(-1)).toBe("n5000");
  });
});

describe("canonicalEdge", () => {
  it("orders symmetric endpoints and leaves directed ones alone", () => {
    expect(canonicalEdge({ from: "b", to: "a", relationship: "contrasts" })).toEqual({ from: "a", to: "b", relationship: "contrasts" });
    expect(canonicalEdge({ from: "b", to: "a", relationship: "extends" })).toEqual({ from: "b", to: "a", relationship: "extends" });
  });
});

describe("indexes and traversal", () => {
  const g = graph([
    edge("related", "concept:C-BR-01", "concept:C-PF-01"),
    edge("applied-in", "concept:C-BR-01", "mission:alpha"),
    edge("applied-in", "concept:C-PF-01", "mission:alpha"),
    edge("recommended-prerequisite", "mission:alpha", "mission:beta"),
    edge("applied-in", "concept:C-BR-01", "lab:alpha-lab"),
  ]);
  const index = buildIndex(g);

  it("index incoming and outgoing edges, sorted", () => {
    expect(index.outgoing.get("concept:C-BR-01")!.map((e) => e.to)).toEqual(["lab:alpha-lab", "mission:alpha", "concept:C-PF-01"]);
    expect(index.incoming.get("mission:alpha")!.map((e) => e.from)).toEqual(["concept:C-BR-01", "concept:C-PF-01"]);
    expect(index.missionByLesson.get("beta")).toBe("mission:beta");
    expect(index.labByLabId.get("alpha-lab")).toBe("lab:alpha-lab");
    expect(index.destinationsByTerritory.get("phantom-flats")).toEqual(["mission:beta", "mission:gamma"]);
  });

  it("walk a cycle once, in breadth-first rings sorted by id", () => {
    expect(neighborhood(index, "mission:alpha", 1).nodeIds).toEqual(["mission:alpha", "concept:C-BR-01", "concept:C-PF-01", "mission:beta"]);
    const two = neighborhood(index, "mission:alpha", 2);
    expect(two.nodeIds).toEqual(["mission:alpha", "concept:C-BR-01", "concept:C-PF-01", "mission:beta", "lab:alpha-lab"]);
    expect(two.edges).toHaveLength(5);
  });

  it("return nothing for an unknown focus", () => {
    expect(neighborhood(index, "mission:nowhere", 2)).toEqual({ nodeIds: [], edges: [] });
  });
});

describe("validatePlacements", () => {
  const nodes = graph().nodes;
  const at = (nodeId: string, mapId: "breaker-ridge" | "phantom-flats", x: number, y: number) =>
    ({ nodeId, mapId, x, y, labelAnchor: "right", minDetailLevel: "territory" }) as const;
  const valid = [
    at("mission:alpha", "breaker-ridge", 0.6, 0.75),
    at("lab:alpha-lab", "breaker-ridge", 0.75, 0.6),
    at("mission:beta", "phantom-flats", 0.5, 0.75),
    at("mission:gamma", "phantom-flats", 0.75, 0.7),
  ];

  it("accept a valid set", () => {
    expect(validatePlacements(valid, nodes)).toEqual([]);
  });

  it("reject a missing, doubled, misplaced or overlapping destination", () => {
    const errors = validatePlacements(
      [
        at("mission:alpha", "phantom-flats", 0.5, 0.5),
        at("mission:beta", "phantom-flats", 0.4, 0.4),
        at("mission:beta", "phantom-flats", 0.41, 0.41),
        at("concept:C-BR-01", "breaker-ridge", 0.5, 0.5),
      ],
      nodes
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        "mission:alpha is placed on phantom-flats but belongs to breaker-ridge",
        "mission:beta has 2 placements, expected 1",
        "mission:gamma has 0 placements, expected 1",
        "lab:alpha-lab has 0 placements, expected 1",
        "concept concept:C-BR-01 has a placement; concepts aren't placed",
        "mission:beta and mission:beta overlap on phantom-flats",
      ])
    );
  });

  it("reject a destination on the landmark's footprint (#354)", () => {
    // Breaker Ridge's footprint is [14, 49, 94, 87]; (54, 68) is its centre.
    const onLandmark = at("mission:alpha", "breaker-ridge", (54 - 4) / 170, (68 - 16) / 139);
    expect(validatePlacements([...valid.slice(1), onLandmark], nodes)).toContain("mission:alpha covers the breaker-ridge landmark");
  });

  it("reject a point outside the territory outline", () => {
    const errors = validatePlacements([...valid.slice(1), at("mission:alpha", "breaker-ridge", 0.99, 0.99)], nodes);
    expect(errors).toContain("mission:alpha is outside breaker-ridge");
  });
});

describe("validateRoutes", () => {
  const g = graph([edge("recommended-prerequisite", "mission:alpha", "mission:beta"), edge("recommended-prerequisite", "mission:beta", "mission:gamma")]);
  const route = (lessons: string[], labs: string[] = []) => ({
    id: "r",
    title: "R",
    objective: "O",
    rationale: "Why.",
    required: lessons.map((lessonSlug) => ({ lessonSlug, rationale: "Because." })),
    supplementaryLabs: labs.map((labId) => ({ labId, rationale: "Because." })),
  });

  it("accept a cross-territory route in prerequisite order with a shipped lab", () => {
    expect(validateRoutes([route(["alpha", "gamma"], ["alpha-lab"])], g)).toEqual([]);
  });

  it("reject an unknown mission or lab, one territory, a repeated id, and a stop before its prerequisite", () => {
    expect(validateRoutes([route(["alpha", "beta", "omega"], ["ghost"])], g)).toEqual([
      "route r: omega is not a mission",
      "route r: lab ghost isn't a shipped lab",
    ]);
    expect(validateRoutes([route(["beta", "gamma"])], g)).toEqual(["route r stays in one territory"]);
    expect(validateRoutes([route(["alpha", "beta"]), route(["alpha", "beta"])], g)).toEqual(["duplicate route r"]);
    expect(validateRoutes([route(["gamma", "alpha"])], g)).toEqual(["route r: gamma comes before its prerequisite alpha"]);
  });
});
