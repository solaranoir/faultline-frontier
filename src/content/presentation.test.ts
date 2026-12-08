import { describe, expect, it } from "vitest";

import type { ContentBlock } from "../schemas/lesson";
import { lessonDiagrams } from "./diagrams";
import { autoSections, presentation, presentationProblems, resolvePresentation } from "./presentation";
import { learningPath } from "./registry";

const blocksOf = (slug: string) => learningPath.find((module) => module.lesson.slug === slug)?.lesson.content;

describe("presentation registry guard (decided in issue 238)", () => {
  it.each(Object.keys(presentation))("%s matches its lesson", (slug) => {
    const blocks = blocksOf(slug);
    expect(blocks, `no lesson "${slug}"`).toBeDefined();
    expect(presentationProblems(blocks!, presentation[slug])).toEqual([]);
  });

  it("places every reviewed diagram exactly once", () => {
    const placed = Object.values(presentation).flatMap((entry) => entry.diagrams?.map((item) => item.diagram) ?? []);
    expect([...placed].sort()).toEqual(Object.keys(lessonDiagrams).sort());
  });

  it("every lesson's automatic anchors are kebab-case and unique", () => {
    for (const { lesson } of learningPath) {
      const ids = autoSections(lesson.content).map((section) => section.id);
      expect(new Set(ids).size, lesson.slug).toBe(ids.length);
      for (const id of ids) expect(id, lesson.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });
});

const text = (content: string): ContentBlock => ({ type: "text", content });
const code: ContentBlock = { type: "code", language: "python", code: "pass" };

describe("drift", () => {
  const blocks = [text("MISSION: intro"), text("1. Consistent hashing. A ring."), code];
  const entry = { diagrams: [{ diagram: "hash-ring-join", blockIndex: 1, blockStart: "1. Consistent hashing." }] };

  it("a block inserted before an entry fails the guard instead of moving the diagram", () => {
    const edited = [text("MISSION: intro"), text("A new paragraph."), ...blocks.slice(1)];
    expect(presentationProblems(edited, entry)).toEqual([
      'diagram "hash-ring-join": block 1 no longer starts with "1. Consistent hashing."',
    ]);
  });

  it("at runtime a mismatched entry is dropped and nothing else changes", () => {
    const edited = [text("MISSION: intro"), text("A new paragraph."), ...blocks.slice(1)];
    expect(resolvePresentation("x", edited, { x: entry }).diagramsAfter.size).toBe(0);
    expect(resolvePresentation("x", blocks, { x: entry }).diagramsAfter.get(1)).toEqual(entry.diagrams);
  });

  it("rejects out-of-range blocks, code blocks, unknown diagrams and duplicate anchors", () => {
    expect(
      presentationProblems(blocks, {
        sections: [
          { id: "a", title: "A", blockIndex: 9, blockStart: "x" },
          { id: "a", title: "A", blockIndex: 2, blockStart: "pass" },
        ],
        diagrams: [{ diagram: "nope", blockIndex: 0, blockStart: "MISSION" }],
      })
    ).toEqual([
      'section "a": block 9 is out of range (the lesson has 3)',
      'anchor "a" is used twice',
      'section "a": block 2 no longer starts with "pass"',
      'diagram "nope" is not in lessonDiagrams',
    ]);
  });
});

describe("autoSections", () => {
  it("takes the title up to the first full stop followed by a space", () => {
    const sections = autoSections([
      text("MISSION: not a section"),
      text("1. Consistent hashing. A ring places nodes."),
      text("4. asyncio.wait(). gather() waits for everything."),
      text("10. tracemalloc for memory leaks. It records allocations."),
      text("2. Consistent hashing. Again."),
    ]);
    expect(sections.map((section) => [section.id, section.title, section.blockIndex])).toEqual([
      ["consistent-hashing", "Consistent hashing", 1],
      ["asyncio-wait", "asyncio.wait()", 2],
      ["tracemalloc-for-memory-leaks", "tracemalloc for memory leaks", 3],
      ["consistent-hashing-2", "Consistent hashing", 4],
    ]);
  });

  it("an explicit sections list replaces the automatic one", () => {
    const blocks = [text("1. Alpha. x"), text("Intro to beta")];
    const resolved = resolvePresentation("x", blocks, {
      x: { sections: [{ id: "beta", title: "Beta", blockIndex: 1, blockStart: "Intro to beta" }] },
    });
    expect(resolved.sections.map((section) => section.id)).toEqual(["beta"]);
    expect(resolvePresentation("y", blocks, {}).sections.map((section) => section.id)).toEqual(["alpha"]);
  });
});

describe("comparisons, annotations and definitions", () => {
  const py = (source: string): ContentBlock => ({ type: "code", language: "python", code: source });
  const blocks = [
    text("Retries need a key. A retry key is a stable token."),
    py("# unsafe\ncheck()\ninsert()"),
    py("# safe\nupsert()"),
    text("Done."),
  ];
  const comparison = { blockIndex: 1, codeStart: "# unsafe", secondStart: "# safe", labels: ["Unsafe", "Safe"] as const };
  const annotation = { blockIndex: 1, codeStart: "# unsafe", line: 2, lineStart: "check()", note: "Another request can pass here too." };
  const definition = { blockIndex: 0, blockStart: "Retries need a key.", term: "retry key" };

  it("accepts entries that match the content", () => {
    const entry = { comparisons: [comparison], annotations: [annotation], definitions: [definition] };
    expect(presentationProblems(blocks, entry)).toEqual([]);
    const resolved = resolvePresentation("x", blocks, { x: entry });
    expect(resolved.comparisons.get(1)).toEqual(comparison);
    expect(resolved.annotations.get(1)).toEqual([annotation]);
    expect(resolved.definitions.get(0)).toEqual(definition);
  });

  it("reports drift and bad metadata, and drops it at runtime", () => {
    const entry = {
      comparisons: [
        { ...comparison, secondStart: "# changed" },
        { ...comparison, blockIndex: 2, codeStart: "# safe", secondStart: "Done." },
        { ...comparison, labels: ["", "x".repeat(41)] as const },
      ],
      annotations: [
        { ...annotation, line: 9 },
        { ...annotation, lineStart: "insert()" },
        { ...annotation, blockIndex: 0, codeStart: "Retries" },
        { ...annotation, note: " " },
      ],
      definitions: [
        { ...definition, term: "idempotency key" },
        { ...definition, blockIndex: 1, blockStart: "# unsafe" },
      ],
    };
    expect(presentationProblems(blocks, entry)).toEqual([
      'comparison at block 1: the next block: block 2 no longer starts with "# changed"',
      "comparison at block 2: the next block: block 3 is not a code block",
      "comparison at block 1: has an empty label",
      "comparison at block 2: overlaps another comparison",
      "comparison at block 1: overlaps another comparison",
      "annotation on block 1: line 9 is out of range (the code has 3)",
      'annotation on block 1: line 2 no longer starts with "insert()"',
      "annotation on block 0: block 0 is not a code block",
      "annotation on block 1: line 2 has an empty note",
      "annotation on block 1: line 2 is annotated twice",
      `definition of "idempotency key": the block doesn't name "idempotency key"`,
      'definition of "retry key": block 1 no longer starts with "# unsafe"',
    ]);
    const resolved = resolvePresentation("x", blocks, { x: entry });
    expect(resolved.comparisons.size).toBe(0);
    expect(resolved.annotations.size).toBe(0);
    expect(resolved.definitions.size).toBe(0);
  });

  it("rejects a label longer than a column heading", () => {
    expect(presentationProblems(blocks, { comparisons: [{ ...comparison, labels: ["Unsafe", "x".repeat(41)] }] })).toEqual([
      `comparison at block 1: label "${"x".repeat(41)}" is longer than 40 characters`,
    ]);
  });

  it("keeps the first of two overlapping comparisons at runtime", () => {
    const three = [...blocks.slice(0, 3), py("# third")];
    const entry = { comparisons: [comparison, { ...comparison, blockIndex: 2, codeStart: "# safe", secondStart: "# third" }] };
    expect([...resolvePresentation("x", three, { x: entry }).comparisons.keys()]).toEqual([1]);
  });
});
