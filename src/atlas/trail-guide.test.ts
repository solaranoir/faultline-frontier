import { describe, expect, it } from "vitest";

import { atlasGraph, routes } from "../content/atlas";
import { buildIndex, missionNodeId } from "../content/atlas/graph";
import { labsByLesson } from "../content/labs";
import { learningModules, learningPath } from "../content/registry";
import type { Progress } from "../progress/progress-schema";
import type { AtlasProgress } from "./selectors";
import { trailGuide, type TrailGuideInput } from "./trail-guide";

const DONE = "2026-12-01T00:00:00.000Z";
const cascade = routes.find((r) => r.id === "surviving-the-cascade")!;
const trail = learningPath.map(({ lesson }) => lesson.slug);

function clearedLesson(slug: string): Progress["lessons"][string] {
  const module = learningModules[slug];
  return {
    lessonCompletedAt: DONE,
    simulationCompletedAt: module.simulation ? DONE : undefined,
    quizAttempts: module.quiz ? [{ score: 100, passed: true, completedAt: DONE }] : [],
    challengeAttempts: module.challenge && !module.challenge.optional ? [{ score: 100, passed: true, verdict: "accepted", completedAt: DONE }] : [],
  };
}
const startedLesson = (): Progress["lessons"][string] => ({ lessonCompletedAt: DONE, quizAttempts: [], challengeAttempts: [] });

function atlas(cleared: string[] = [], started: string[] = []): AtlasProgress {
  const lessons: Progress["lessons"] = {};
  for (const slug of cleared) lessons[slug] = clearedLesson(slug);
  for (const slug of started) lessons[slug] = startedLesson();
  return { progress: { version: 1, lessons }, loadStatus: "loaded" };
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  let state = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    state = (state * 1103515245 + 12345) % 2147483648;
    const j = state % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

describe("Trail Guide (P5-07-08, P5-07-09)", () => {
  it("1. continues the selected route at its next unfinished mission", () => {
    const first = cascade.required[0].lessonSlug;
    expect(trailGuide({ atlas: atlas(), route: cascade })).toMatchObject({ rule: "continue-route", target: missionNodeId(first) });
    const second = cascade.required[1].lessonSlug;
    expect(trailGuide({ atlas: atlas([first]), route: cascade })).toMatchObject({ rule: "continue-route", target: missionNodeId(second) });
  });

  it("2. resumes a started mission, earliest on the trail first", () => {
    const [a, b] = [trail[5], trail[2]];
    expect(trailGuide({ atlas: atlas([], [a, b]) })).toEqual({ rule: "resume-mission", target: missionNodeId(b), because: [missionNodeId(b)] });
  });

  it("3. suggests the route's lab once the route is cleared, until it has been run", () => {
    const required = cascade.required.map((s) => s.lessonSlug);
    const done = atlas(required);
    const lab = cascade.supplementaryLabs[0].labId;
    expect(trailGuide({ atlas: done, route: cascade })).toMatchObject({ rule: "related-lab", target: `lab:${lab}` });

    const lessonSlug = Object.values(labsByLesson).find((l) => l.id === lab)!.lessonSlug;
    const withRun = structuredClone(done);
    withRun.progress.lessons[lessonSlug] = {
      ...(withRun.progress.lessons[lessonSlug] ?? { quizAttempts: [], challengeAttempts: [] }),
      labRuns: [{ labId: lab, model: { id: "m", version: 1 }, seed: 1, controls: {}, status: "completed", goals: {}, traceHash: "0000abcd", completedAt: DONE }],
    };
    expect(trailGuide({ atlas: withRun, route: cascade })?.target).not.toBe(`lab:${lab}`);
  });

  it("4 to 6. falls through related missions, foundations, then the start", () => {
    // With no route and nothing done, the trail's first mission.
    expect(trailGuide({ atlas: atlas() })).toEqual({ rule: "start-here", target: missionNodeId(trail[0]), because: [] });
    // Clearing the first mission: something related to it (a lab, then a connected mission).
    const next = trailGuide({ atlas: atlas([trail[0]]) });
    expect(["related-lab", "related-mission", "review-foundation"]).toContain(next?.rule);
    expect(next?.because).toEqual([missionNodeId(trail[0])]);
  });

  it("returns nothing when progress is unknown, never treating unknown as unfinished", () => {
    expect(trailGuide({ atlas: { ...atlas(), loadStatus: "unavailable" }, route: cascade })).toBeUndefined();
  });

  it("never suggests an unavailable lesson", () => {
    const first = cascade.required[0].lessonSlug;
    const result = trailGuide({ atlas: atlas(), route: cascade, isAvailable: (slug) => slug !== first });
    expect(result?.target).toBe(missionNodeId(cascade.required[1].lessonSlug));
    expect(trailGuide({ atlas: atlas(), isAvailable: () => false })).toBeUndefined();
  });

  it("returns nothing when nothing is eligible: everything cleared and every lab run", () => {
    const all = atlas(trail);
    for (const lab of Object.values(labsByLesson)) {
      all.progress.lessons[lab.lessonSlug]!.labRuns = [{ labId: lab.id, model: { id: "m", version: 1 }, seed: 1, controls: {}, status: "completed", goals: {}, traceHash: "0000abcd", completedAt: DONE }];
    }
    expect(trailGuide({ atlas: all })).toBeUndefined();
    expect(trailGuide({ atlas: all, route: cascade })).toBeUndefined();
  });

  it("is stable for shuffled graph and lab inputs", () => {
    const scenarios: TrailGuideInput[] = [
      { atlas: atlas() },
      { atlas: atlas([trail[0]]) },
      { atlas: atlas([trail[0], trail[1]]) },
      { atlas: atlas(cascade.required.map((s) => s.lessonSlug)), route: cascade },
      { atlas: atlas([], [trail[3]]) },
    ];
    for (const scenario of scenarios) {
      const expected = trailGuide(scenario);
      for (const seed of [1, 7, 42]) {
        const index = buildIndex({ nodes: shuffled(atlasGraph.nodes, seed), edges: shuffled(atlasGraph.edges, seed + 1) });
        const labs = new Map(shuffled(Object.values(labsByLesson).map((l) => [l.id, l.lessonSlug] as [string, string]), seed));
        expect(trailGuide({ ...scenario, index, labs })).toEqual(expected);
      }
    }
  });
});

describe("evidence adapter (P5-07-10)", () => {
  it("lists existing records with dates only, and nothing when progress is unknown", async () => {
    const { missionRecords, labRecords } = await import("./evidence");
    const slug = trail[0];
    const records = missionRecords(slug, atlas([slug]))!;
    expect(records.map((r) => r.label)).toContain("Field Manual marked complete");
    expect(records.every((r) => r.at === DONE)).toBe(true);
    expect(Object.keys(records[0]).sort()).toEqual(["at", "label"]);
    expect(missionRecords(slug, atlas())).toEqual([]);
    expect(missionRecords(slug, { ...atlas(), loadStatus: "unavailable" })).toBeUndefined();
    const lab = Object.values(labsByLesson)[0];
    expect(labRecords(lab.id, lab.lessonSlug, atlas())).toEqual({ runs: 0, allGoalsMet: 0 });
  });
});
