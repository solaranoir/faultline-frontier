import { describe, expect, it } from "vitest";

import { atlasGraph, placements } from "../content/atlas";
import { labsByLesson } from "../content/labs";
import { learningModules, learningPath, type LearningModule } from "../content/registry";
import type { Progress } from "../progress/progress-schema";
import {
  destinations,
  destinationsById,
  destinationPath,
  destinationsIn,
  moduleActivities,
  relationshipLinks,
  type Destination,
} from "./destinations";
import {
  DEFAULT_DIRECTORY_FILTERS,
  directoryFiltersToParams,
  filterDestinations,
  parseDirectoryFilters,
} from "./directory-filters";
import { labRunCount, missionStatus, territoryProgress, type AtlasProgress } from "./selectors";

const EMPTY: Progress = { version: 1, lessons: {} };
const known = (progress: Progress = EMPTY): AtlasProgress => ({ progress, loadStatus: "loaded" });
const unknown: AtlasProgress = { progress: EMPTY, loadStatus: "unavailable" };

const MANUAL_DONE = "2026-12-01T00:00:00.000Z";

/** Progress that clears a lesson under its own completion rules. */
function cleared(slug: string): Progress["lessons"][string] {
  const module = learningModules[slug];
  return {
    lessonCompletedAt: MANUAL_DONE,
    simulationCompletedAt: module.simulation ? MANUAL_DONE : undefined,
    quizAttempts: module.quiz ? [{ score: 100, passed: true, completedAt: MANUAL_DONE }] : [],
    challengeAttempts: module.challenge && !module.challenge.optional ? [{ score: 100, passed: true, verdict: "accepted", completedAt: MANUAL_DONE }] : [],
  };
}

describe("destinations (P5-05-02)", () => {
  it("resolve every mission and lab node in the graph, and nothing else", () => {
    const nodes = atlasGraph.nodes.filter((node) => node.kind !== "concept").map((node) => node.id).sort();
    expect(destinations.map((d) => d.nodeId).sort()).toEqual(nodes);
    expect(destinations.filter((d) => d.kind === "mission")).toHaveLength(learningPath.length);
    expect(destinations.filter((d) => d.kind === "lab")).toHaveLength(Object.keys(labsByLesson).length);
  });

  it("are the destinations the map places, so the map and the directory match", () => {
    expect(placements.map((p) => p.nodeId).sort()).toEqual(destinations.map((d) => d.nodeId).sort());
  });

  it("run in trail order, each lab right after its lesson", () => {
    const order = destinations.map((d) => `${d.trailNumber}:${d.kind}`);
    const sorted = [...destinations].sort((a, b) => a.trailNumber - b.trailNumber || (a.kind === "mission" ? -1 : 1));
    expect(order).toEqual(sorted.map((d) => `${d.trailNumber}:${d.kind}`));
    expect(destinations[0]).toMatchObject({ kind: "mission", trailNumber: 1, lessonSlug: learningPath[0].lesson.slug });
  });

  it("link only to existing lesson and activity routes (P5-05-09)", () => {
    for (const d of destinations) {
      expect(d.href, d.nodeId).toMatch(/^\/lessons\/[a-z0-9-]+(\/lab)?$/);
      if (d.kind === "lab") expect(d.href).toBe(`/lessons/${d.lessonSlug}/lab`);
      else for (const activity of d.activities) expect(activity.href, d.nodeId).toMatch(new RegExp(`^/lessons/${d.lessonSlug}(/(simulation|lab|quiz|challenge))?$`));
    }
  });

  it("reuse lesson metadata as written, and the activity tabs' names", () => {
    const first = destinationsById.get(`mission:${learningPath[0].lesson.slug}`) as Extract<Destination, { kind: "mission" }>;
    const { lesson } = learningPath[0];
    expect(first).toMatchObject({ title: lesson.title, summary: lesson.summary, difficulty: lesson.difficulty, estimatedMinutes: lesson.estimatedMinutes, objectives: lesson.learningObjectives });
    expect(first.activities[0]).toEqual({ label: "Field Manual", href: `/lessons/${lesson.slug}` });
    expect(moduleActivities(learningPath[0]).map((a) => a.label)).toEqual(first.activities.map((a) => a.label));
  });

  it("carry their concepts, from the graph's applied-in edges", () => {
    const withConcepts = destinations.filter((d) => d.concepts.length > 0);
    expect(withConcepts.length).toBeGreaterThan(destinations.length / 2);
    for (const d of withConcepts) for (const concept of d.concepts) expect(concept.title).not.toBe(concept.id);
  });

  it("belong to one territory each and select themselves in that territory's view", () => {
    for (const d of destinations) expect(destinationsIn(d.territoryId)).toContain(d);
    const d = destinations[0];
    expect(destinationPath(d)).toBe(`/atlas/territories/${d.territoryId}?destination=${encodeURIComponent(d.nodeId)}`);
  });

  it("list relationships to other destinations, deduplicated and in a stable order", () => {
    const withLinks = destinations.find((d) => relationshipLinks(d.nodeId).length > 1)!;
    const links = relationshipLinks(withLinks.nodeId);
    expect(links.every((link) => link.destination.nodeId !== withLinks.nodeId)).toBe(true);
    expect(new Set(links.map((l) => `${l.label}|${l.destination.nodeId}`)).size).toBe(links.length);
    expect(relationshipLinks(withLinks.nodeId)).toEqual(links);
  });
});

describe("progress adapter (P5-05-05, P5-05-06)", () => {
  const territory = destinations[0].territoryId;
  const missions = destinationsIn(territory).filter((d) => d.kind === "mission");

  it("uses the trail's own status for missions", () => {
    const slug = missions[0].lessonSlug;
    expect(missionStatus(slug, known())).toBe("not-started");
    expect(missionStatus(slug, known({ version: 1, lessons: { [slug]: { lessonCompletedAt: MANUAL_DONE, quizAttempts: [], challengeAttempts: [] } } }))).toBe("in-progress");
    expect(missionStatus(slug, known({ version: 1, lessons: { [slug]: cleared(slug) } }))).toBe("cleared");
  });

  it("treats unknown progress as unknown, never as zero", () => {
    expect(missionStatus(missions[0].lessonSlug, unknown)).toBe("unknown");
    expect(territoryProgress(destinationsIn(territory), unknown)).toEqual({ kind: "unavailable" });
    const lab = destinations.find((d): d is Extract<Destination, { kind: "lab" }> => d.kind === "lab")!;
    expect(labRunCount(lab, unknown)).toBeUndefined();
    expect(labRunCount(lab, known())).toBe(0);
  });

  it("counts each mission once, however often it appears", () => {
    const slug = missions[0].lessonSlug;
    const twice = [...destinationsIn(territory), missions[0], missions[0]];
    const progress = known({ version: 1, lessons: { [slug]: cleared(slug) } });
    expect(territoryProgress(twice, progress)).toEqual({ kind: "counted", cleared: 1, total: missions.length });
  });

  it("never counts labs, even with lab runs", () => {
    const labs = destinations.filter((d) => d.kind === "lab");
    expect(territoryProgress(labs, known())).toEqual({ kind: "empty" });
    const withLab = destinationsIn(territory);
    expect(territoryProgress(withLab, known())).toEqual({ kind: "counted", cleared: 0, total: missions.length });
  });

  it("shows no count for an empty denominator", () => {
    expect(territoryProgress([], known())).toEqual({ kind: "empty" });
  });

  it("is unknown for a lesson the registry doesn't have", () => {
    const none = () => undefined as LearningModule | undefined;
    expect(missionStatus("gone", known(), none)).toBe("unknown");
  });
});

describe("directory filters (P5-05-07, P5-05-08)", () => {
  it("round-trip through the URL, dropping defaults and unknown values", () => {
    const filters = { query: "Retry", territory: "signal-basin", kind: "lab", status: "cleared" } as const;
    expect(parseDirectoryFilters(directoryFiltersToParams(filters))).toEqual(filters);
    expect(directoryFiltersToParams(DEFAULT_DIRECTORY_FILTERS).toString()).toBe("");
    expect(parseDirectoryFilters(new URLSearchParams("territory=atlantis&kind=quest&status=done"))).toEqual(DEFAULT_DIRECTORY_FILTERS);
  });

  it("search titles, concepts and territory names, ignoring case", () => {
    const all = (query: string) => filterDestinations(destinations, { ...DEFAULT_DIRECTORY_FILTERS, query }, known());
    const d = destinations[0];
    expect(all(d.title.toUpperCase())).toContain(d);
    const concept = destinations.find((x) => x.concepts.length > 0)!;
    expect(all(concept.concepts[0].title.toLowerCase())).toContain(concept);
    expect(all("phantom flats").length).toBe(destinationsIn("phantom-flats").length);
    expect(all("zzz-no-such-thing")).toEqual([]);
  });

  it("filter by territory and kind, combined with AND", () => {
    const labs = filterDestinations(destinations, { ...DEFAULT_DIRECTORY_FILTERS, territory: "breaker-ridge", kind: "lab" }, known());
    expect(labs.length).toBeGreaterThan(0);
    expect(labs.every((d) => d.kind === "lab" && d.territoryId === "breaker-ridge")).toBe(true);
  });

  it("filter by status only when progress is known", () => {
    const filters = { ...DEFAULT_DIRECTORY_FILTERS, status: "not-started" as const };
    expect(filterDestinations(destinations, filters, known())).toHaveLength(learningPath.length);
    expect(filterDestinations(destinations, filters, unknown)).toHaveLength(destinations.length);
  });
});

describe("route progress (P5-01-06)", () => {
  it("counts required missions once each, never labs, and is unavailable when progress is unknown", async () => {
    const { routeProgress } = await import("./selectors");
    const route = { required: [{ lessonSlug: missions()[0] }, { lessonSlug: missions()[1] }, { lessonSlug: missions()[0] }] };
    const slug = missions()[0];
    expect(routeProgress(route, known({ version: 1, lessons: { [slug]: cleared(slug) } }))).toEqual({ kind: "counted", cleared: 1, total: 2 });
    expect(routeProgress(route, unknown)).toEqual({ kind: "unavailable" });
  });
});

function missions() {
  return destinations.filter((d) => d.kind === "mission").map((d) => d.lessonSlug);
}
