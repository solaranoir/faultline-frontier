import { describe, expect, it } from "vitest";

import { learningPath } from "../content/registry";
import { EMPTY_PROGRESS, type LessonCompletion } from "../progress/progress-schema";
import {
  categoryLabel,
  completionStatus,
  DEFAULT_FILTERS,
  filterEntries,
  filtersToParams,
  isDefault,
  parseFilters,
  registryCategories,
} from "./catalog-filters";
import { trailEntries, type TrailEntry } from "./selectors";

const entries = trailEntries(learningPath, EMPTY_PROGRESS);
const categories = registryCategories(entries);
const slugs = (list: TrailEntry[]) => list.map((entry) => entry.module.lesson.slug);
const done = (completed: number, total = 4) => ({ completed, total, percentage: 0 }) as LessonCompletion;

/** The same entries with the first one cleared and the second in progress. */
const withProgress: TrailEntry[] = entries.map((entry, index) =>
  index === 0 ? { ...entry, completion: done(4) } : index === 1 ? { ...entry, completion: done(1) } : entry
);

describe("filterEntries", () => {
  it("shows everything by default, in registry order", () => {
    expect(slugs(filterEntries(entries, DEFAULT_FILTERS))).toEqual(slugs(entries));
  });

  it("searches title and summary, trimmed and case-insensitive", () => {
    const hits = filterEntries(entries, { ...DEFAULT_FILTERS, query: "   CIRCUIT breaker  " });
    expect(slugs(hits)).toContain("circuit-breaker-recovery");
    const summaryWord = learningPath[2].lesson.summary.split(" ").find((word) => word.length > 8)!;
    expect(slugs(filterEntries(entries, { ...DEFAULT_FILTERS, query: summaryWord.toUpperCase() }))).toContain(
      learningPath[2].lesson.slug
    );
  });

  it("treats a whitespace-only search as no search", () => {
    expect(filterEntries(entries, { ...DEFAULT_FILTERS, query: "   " })).toHaveLength(entries.length);
  });

  it("filters by category", () => {
    const python = filterEntries(entries, { ...DEFAULT_FILTERS, category: "python" });
    expect(python.length).toBeGreaterThan(0);
    expect(python.every((entry) => entry.module.lesson.category === "python")).toBe(true);
  });

  it("filters by status", () => {
    const pick = (status: "cleared" | "in-progress" | "not-started") =>
      slugs(filterEntries(withProgress, { ...DEFAULT_FILTERS, status }));
    expect(pick("cleared")).toEqual([learningPath[0].lesson.slug]);
    expect(pick("in-progress")).toEqual([learningPath[1].lesson.slug]);
    expect(pick("not-started")).toHaveLength(entries.length - 2);
  });

  it("combines search, category and status with AND", () => {
    const python = entries.find((entry) => entry.module.lesson.category === "python")!.module.lesson;
    const word = python.title.split(/\W+/)[0];
    const hits = filterEntries(entries, { query: word, category: "python", status: "not-started" });
    expect(slugs(hits)).toContain(python.slug);
    expect(filterEntries(entries, { query: word, category: "python", status: "cleared" })).toEqual([]);
  });

  it("returns nothing when nothing matches, and nothing from an empty curriculum", () => {
    expect(filterEntries(entries, { ...DEFAULT_FILTERS, query: "zzz-no-such-lesson" })).toEqual([]);
    expect(filterEntries([], DEFAULT_FILTERS)).toEqual([]);
  });

  it("keeps each card's registry trail number when others are hidden", () => {
    const python = filterEntries(entries, { ...DEFAULT_FILTERS, category: "python" });
    for (const entry of python) expect(entries[entry.trailNumber - 1]).toBe(entry);
  });
});

describe("URL state", () => {
  it("round-trips non-default filters and omits defaults", () => {
    const filters = { query: "retry", category: "python", status: "in-progress" as const };
    expect(parseFilters(filtersToParams(filters), categories)).toEqual(filters);
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe("");
  });

  it("falls back to the default for unknown values", () => {
    const parsed = parseFilters(new URLSearchParams("category=astrology&status=done&q=x"), categories);
    expect(parsed).toEqual({ query: "x", category: "all", status: "all" });
  });

  it("reset is the default", () => {
    expect(isDefault(DEFAULT_FILTERS)).toBe(true);
    expect(isDefault({ ...DEFAULT_FILTERS, query: "  " })).toBe(true);
    expect(isDefault({ ...DEFAULT_FILTERS, status: "cleared" })).toBe(false);
  });
});

describe("labels and status", () => {
  it("labels every registry category, and any other readably", () => {
    expect(categories.map(categoryLabel)).toEqual(["Distributed systems", "Python"]);
    expect(categoryLabel("site-reliability")).toBe("Site reliability");
  });

  it("derives status from completion", () => {
    expect(completionStatus(done(0))).toBe("not-started");
    expect(completionStatus(done(2))).toBe("in-progress");
    expect(completionStatus(done(4))).toBe("cleared");
    expect(completionStatus(done(0, 0))).toBe("not-started");
  });
});
