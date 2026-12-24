import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { concepts } from "../concepts";
import { labsByLesson } from "../labs";
import { learningPath } from "../registry";
import { atlasGraph, atlasIndex, atlasReferences, conceptDefinitions, neighborhood, placements, routes } from ".";
import { validateGraph } from "./graph";
import { TERRITORY_MAP_VIEWBOX, validatePlacements } from "./placements";
import { validateRoutes } from "./routes";
import { TERRITORY_IDS, territories, territoryForLesson } from "./territories";

/** The published atlas registry passes every check (P5-03-04 to P5-03-12). */

describe("territories", () => {
  it("are the six from the cartography manifest, in its order", () => {
    expect(territories.map((territory) => territory.id)).toEqual([...TERRITORY_IDS]);
  });

  it("match each territory map's viewBox", () => {
    for (const id of TERRITORY_IDS) {
      const svg = readFileSync(`docs/design/phase5/assets/territories/${id}.svg`, "utf8");
      const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1].split(" ").map(Number);
      expect(viewBox, id).toEqual([...TERRITORY_MAP_VIEWBOX[id]]);
    }
  });

  it("give every lesson exactly one territory, as the gate's table records (#241)", () => {
    const counts = Object.fromEntries(TERRITORY_IDS.map((id) => [id, 0]));
    for (const { lesson } of learningPath) {
      const territory = territoryForLesson(lesson.slug);
      expect(territory, lesson.slug).toBeDefined();
      counts[territory!] += 1;
    }
    expect(counts).toEqual({
      "breaker-ridge": 12,
      "signal-basin": 11,
      "deadlock-canyon": 7,
      "phantom-flats": 17,
      "the-forge": 17,
      "the-last-outpost": 8,
    });
  });
});

describe("curriculum graph", () => {
  it("is valid against the lesson, lab and concept registries", () => {
    expect(validateGraph(atlasGraph, atlasReferences)).toEqual([]);
  });

  it("has one node per lesson, lab and concept", () => {
    const kinds = atlasGraph.nodes.map((node) => node.kind);
    expect(kinds.filter((kind) => kind === "mission")).toHaveLength(learningPath.length);
    expect(kinds.filter((kind) => kind === "lab")).toHaveLength(Object.keys(labsByLesson).length);
    expect(kinds.filter((kind) => kind === "concept")).toHaveLength(concepts.length);
  });

  it("turns every lesson-title prerequisite into an edge", () => {
    const titles = new Set(learningPath.map(({ lesson }) => lesson.title));
    const expected = learningPath.reduce(
      (sum, { lesson }) => sum + lesson.prerequisites.filter((title) => titles.has(title)).length,
      0
    );
    const derived = atlasGraph.edges.filter((edge) => edge.source === "lesson-prerequisite");
    expect(derived).toHaveLength(expected);
    expect(derived.every((edge) => edge.relationship === "recommended-prerequisite")).toBe(true);
  });

  it("links every mission to at least one concept, and every lab to the concepts its goals exercise", () => {
    for (const node of atlasGraph.nodes) {
      if (node.kind === "concept") continue;
      const applied = atlasIndex.incoming.get(node.id)?.filter((edge) => edge.relationship === "applied-in") ?? [];
      expect(applied.length, node.id).toBeGreaterThan(0);
    }
  });

  it("gives every edge an explanation and lesson evidence", () => {
    for (const edge of atlasGraph.edges) {
      expect(edge.explanation.trim().length, edge.id).toBeGreaterThan(0);
      expect(edge.evidence.length, edge.id).toBeGreaterThan(0);
    }
  });

  it("cites, for each editorial concept pair, a lesson that teaches both concepts", async () => {
    const { conceptMap } = await import("../concept-map");
    for (const edge of atlasGraph.edges.filter((candidate) => candidate.source === "editorial")) {
      const from = atlasIndex.nodesById.get(edge.from)!;
      const to = atlasIndex.nodesById.get(edge.to)!;
      if (from.kind === "concept" && to.kind === "concept") {
        const taught = edge.evidence.some((slug) => {
          const map = conceptMap[slug];
          const items = [map.lesson, ...Object.values(map.quiz), ...Object.values(map.tests), ...Object.values(map.goals)];
          return items.some((ids) => ids.includes(from.conceptId as never) && ids.includes(to.conceptId as never));
        });
        expect(taught, edge.id).toBe(true);
      } else if (to.kind === "mission") {
        expect(edge.evidence, edge.id).toContain(to.lessonSlug);
      }
    }
  });

  it("indexes destinations by territory and edges in both directions", () => {
    expect(atlasIndex.destinationsByTerritory.get("the-last-outpost")).toEqual([
      "mission:fault-injection",
      "mission:distributed-tracing",
      "mission:pytest-fixtures",
      "mission:error-budgets",
      "mission:queue-tracing",
      "mission:green-dashboard",
      "mission:one-contract",
      "mission:testing-assumptions",
      "lab:silent-outpost",
    ]);
    const incoming = atlasIndex.incoming.get("mission:recovery-stampede")!.map((edge) => edge.id);
    expect(incoming).toContain("recommended-prerequisite:mission:circuit-breaker-recovery->mission:recovery-stampede");
    expect(incoming).toContain("mitigates:concept:C-BR-01->mission:recovery-stampede");
    const outgoing = atlasIndex.outgoing.get("mission:circuit-breaker-recovery")!.map((edge) => edge.to);
    expect(outgoing).toContain("mission:recovery-stampede");
  });

  it("traverses the real graph's cycles (related pairs, concept to mission and back) and stops at the depth", () => {
    const one = neighborhood(atlasIndex, "concept:C-PF-01", 1);
    const two = neighborhood(atlasIndex, "concept:C-PF-01", 2);
    expect(one.nodeIds[0]).toBe("concept:C-PF-01");
    expect(new Set(two.nodeIds).size).toBe(two.nodeIds.length);
    expect(two.nodeIds.length).toBeGreaterThan(one.nodeIds.length);
    expect(neighborhood(atlasIndex, "concept:C-PF-01", 2)).toEqual(two);
  });
});

describe("concept definitions", () => {
  it("define all 24 concepts, and nothing else", () => {
    expect(Object.keys(conceptDefinitions).sort()).toEqual(concepts.map((concept) => concept.id).sort());
    for (const definition of Object.values(conceptDefinitions)) expect(definition.length).toBeGreaterThan(40);
  });
});

describe("placements", () => {
  it("place every mission and lab once, inside its territory and clear of the others", () => {
    expect(validatePlacements(placements, atlasGraph.nodes)).toEqual([]);
  });
});

describe("Atlas Routes", () => {
  it("are the five candidates, valid against the graph", () => {
    expect(routes.map((route) => route.id)).toEqual([
      "surviving-the-cascade",
      "integrity-trail",
      "concurrent-frontier",
      "signals-in-the-dark",
      "reliability-engineers-trail",
    ]);
    expect(validateRoutes(routes, atlasGraph)).toEqual([]);
  });

  it("keep the kit's membership: same missions and lab as candidates.json", () => {
    const candidates = JSON.parse(readFileSync("docs/design/phase5/expeditions/candidates.json", "utf8")) as {
      id: string;
      requiredLessonIds: string[];
      supplementaryLabCandidate: string;
    }[];
    const slugById = new Map(learningPath.map(({ lesson }) => [lesson.id, lesson.slug]));
    for (const candidate of candidates) {
      const route = routes.find((entry) => entry.id === candidate.id)!;
      expect(route.required.map((step) => step.lessonSlug).sort(), candidate.id).toEqual(
        candidate.requiredLessonIds.map((id) => slugById.get(id)).sort()
      );
      expect(route.supplementaryLabs.map((lab) => lab.labId)).toEqual([candidate.supplementaryLabCandidate]);
    }
  });
});
