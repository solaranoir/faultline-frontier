import { describe, expect, it } from "vitest";

import { atlasGraph, atlasIndex } from "../content/atlas";
import { buildIndex } from "../content/atlas/graph";
import {
  directRelationships,
  layoutNetwork,
  MAX_EDGES,
  MAX_NODES,
  NETWORK_SIZE,
  networkView,
  networkViewBox,
  nodeTitle,
  wrapLabel,
  type NetworkView,
} from "./network";

/** A deterministic shuffle (mulberry32), so the test itself is repeatable. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const plain = (view: NetworkView | undefined) => view && { ...view, parent: [...view.parent].sort() };
const title = (id: string) => nodeTitle(atlasIndex.nodesById.get(id)!);
const focus = "concept:C-BR-01";

describe("Engineering Network traversal (P5-06-01, P5-06-02)", () => {
  it("gives the same one- and two-hop result for shuffled inputs", () => {
    for (const seed of [1, 2, 3]) {
      const index = buildIndex({ nodes: shuffled(atlasGraph.nodes, seed), edges: shuffled(atlasGraph.edges, seed + 10) });
      for (const depth of [1, 2] as const) {
        for (const node of atlasGraph.nodes.slice(0, 20)) {
          expect(plain(networkView(index, node.id, { depth })), `${node.id} depth ${depth}`).toEqual(plain(networkView(atlasIndex, node.id, { depth })));
        }
      }
    }
  });

  it("puts the focus alone in ring 0, and each node in the ring of its shortest distance", () => {
    const view = networkView(atlasIndex, focus, { depth: 2 })!;
    expect(view.rings[0]).toEqual([focus]);
    const ring1 = new Set(directRelationships(atlasIndex, focus).flatMap((edge) => [edge.from, edge.to]).filter((id) => id !== focus));
    expect(new Set(view.rings[1])).toEqual(ring1);
    for (const id of view.rings[2] ?? []) expect(ring1.has(id)).toBe(false);
  });

  it("returns nothing for an unknown focus", () => {
    expect(networkView(atlasIndex, "concept:C-ZZ-99", { depth: 1 })).toBeUndefined();
  });

  it("follows only the chosen relationship when filtered (P5-06-09)", () => {
    const view = networkView(atlasIndex, focus, { depth: 2, relationship: "applied-in" })!;
    expect(view.edges.length).toBeGreaterThan(0);
    expect(view.edges.every((edge) => edge.relationship === "applied-in")).toBe(true);
  });
});

describe("budget (P5-06-03)", () => {
  it("never exceeds 40 nodes or 80 edges, and says when it cut something", () => {
    let truncatedCount = 0;
    for (const node of atlasGraph.nodes) {
      const view = networkView(atlasIndex, node.id, { depth: 2 })!;
      const nodes = view.rings.flat();
      expect(nodes.length).toBeLessThanOrEqual(MAX_NODES);
      expect(view.edges.length).toBeLessThanOrEqual(MAX_EDGES);
      for (const edge of view.edges) expect(nodes.includes(edge.from) && nodes.includes(edge.to)).toBe(true);
      if (view.truncated) truncatedCount++;
    }
    // Some real two-hop neighbourhoods are larger than the budget, so truncation is exercised on real data.
    expect(truncatedCount).toBeGreaterThan(0);
  });

  it("keeps nearer nodes and the focus's own edges first, and counts what it cut", () => {
    const full = networkView(atlasIndex, focus, { depth: 2 })!;
    const small = networkView(atlasIndex, focus, { depth: 2, maxNodes: 5, maxEdges: 3 })!;
    expect(small.rings.flat()).toEqual(full.rings.flat().slice(0, 5));
    expect(small.edges).toHaveLength(3);
    expect(small.edges.every((edge) => edge.from === focus || edge.to === focus)).toBe(true);
    expect(small.truncated).toEqual({ nodes: full.rings.flat().length - 5, edges: expect.any(Number) });
    expect(small.truncated!.edges).toBeGreaterThan(0);
  });
});

describe("layout (P5-06-04, P5-06-05)", () => {
  it("is deterministic and keeps every node inside the drawing", () => {
    const view = networkView(atlasIndex, focus, { depth: 2 })!;
    const a = layoutNetwork(view, title);
    expect(layoutNetwork(view, title)).toEqual(a);
    expect(a[0]).toMatchObject({ id: focus, x: NETWORK_SIZE / 2, y: NETWORK_SIZE / 2 });
    for (const node of a) {
      expect(node.x).toBeGreaterThan(0);
      expect(node.x).toBeLessThan(NETWORK_SIZE);
      expect(node.y).toBeGreaterThan(0);
      expect(node.y).toBeLessThan(NETWORK_SIZE);
    }
  });

  it("frames every node and label, so nothing is clipped", () => {
    for (const node of atlasGraph.nodes) {
      const laid = layoutNetwork(networkView(atlasIndex, node.id, { depth: 2 })!, title);
      const [x, y, w, h] = networkViewBox(laid);
      for (const n of laid) {
        const width = Math.max(...n.label.lines.map((l) => l.length)) * 5.6;
        const lx = n.label.anchor === "start" ? n.label.x : n.label.anchor === "end" ? n.label.x - width : n.label.x - width / 2;
        expect(lx).toBeGreaterThanOrEqual(x);
        expect(lx + width).toBeLessThanOrEqual(x + w);
        expect(n.label.y - 10).toBeGreaterThanOrEqual(y);
        expect(n.label.y + n.label.lines.length * 12).toBeLessThanOrEqual(y + h);
      }
    }
  });

  it("wraps long labels at word boundaries, with an ellipsis past three lines", () => {
    expect(wrapLabel("Circuit breaker behavior")).toEqual(["Circuit breaker", "behavior"]);
    const lines = wrapLabel("Accepting Work Isn't Finishing It: Breakers, Backpressure, and Concurrent Failures");
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith("…")).toBe(true);
  });

  it("moves a label outward when it would overlap an earlier one, for most real neighbourhoods", () => {
    let overlapping = 0;
    let total = 0;
    for (const node of atlasGraph.nodes) {
      const laid = layoutNetwork(networkView(atlasIndex, node.id, { depth: 1 })!, title);
      const boxes = laid.map((n) => {
        const width = Math.max(...n.label.lines.map((l) => l.length)) * 5.6;
        const x1 = n.label.anchor === "start" ? n.label.x : n.label.anchor === "end" ? n.label.x - width : n.label.x - width / 2;
        return { x1, x2: x1 + width, y1: n.label.y - 10, y2: n.label.y - 10 + n.label.lines.length * 12 };
      });
      for (let i = 0; i < boxes.length; i++)
        for (let j = 0; j < i; j++) {
          total++;
          const [p, q] = [boxes[i], boxes[j]];
          if (p.x1 < q.x2 && q.x1 < p.x2 && p.y1 < q.y2 && q.y1 < p.y2) overlapping++;
        }
    }
    expect(overlapping / total).toBeLessThan(0.01);
  });
});
