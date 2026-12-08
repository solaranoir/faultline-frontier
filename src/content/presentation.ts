import type { ContentBlock } from "../schemas/lesson";
import { lessonDiagrams } from "./diagrams";

/**
 * Presentation metadata (7.3, contract decided in #238): an optional registry
 * keyed by lesson slug, kept apart from lesson content, so the Field Manual can
 * add section anchors and diagrams without changing the lesson schema.
 *
 * Every entry names the block it follows by `blockIndex` AND `blockStart`, the
 * block's opening words. Blocks have no ids, so a lesson edit that inserts a
 * block would otherwise move every later entry silently; the guard test fails
 * instead, and at runtime an entry that doesn't match is dropped. Invalid
 * metadata never hides content.
 */

export type BlockRef = {
  /** The block this item follows, counted from 0. */
  blockIndex: number;
  /** The opening words of that block, checked on every use. */
  blockStart: string;
};

export type PresentationSection = BlockRef & {
  /** Anchor id: kebab-case, unique in the lesson, never changed once published. */
  id: string;
  title: string;
};

export type PresentationDiagram = BlockRef & {
  /** An id in `lessonDiagrams`. Its anchor is `diagram-<id>`. */
  diagram: string;
};

export type Presentation = {
  sections?: readonly PresentationSection[];
  diagrams?: readonly PresentationDiagram[];
};

export const presentation: Readonly<Record<string, Presentation>> = {
  "circuit-breaker-recovery": {
    diagrams: [{ diagram: "breaker-states", blockIndex: 0, blockStart: "Circuit breakers prevent repeated calls" }],
  },
  "duplicate-writes": {
    diagrams: [{ diagram: "phantom-post", blockIndex: 2, blockStart: "The client generates a stable idempotency key" }],
  },
  "graceful-degradation": {
    diagrams: [{ diagram: "fallback-decision", blockIndex: 1, blockStart: "Frontier scenario: the forecast API is down." }],
  },
  "what-happened-vs-known": {
    diagrams: [{ diagram: "delivery-gaps", blockIndex: 0, blockStart: "MISSION: A committed transaction" }],
  },
  "expiring-claim": {
    diagrams: [{ diagram: "expiring-lease", blockIndex: 1, blockStart: "1. Lease renewal." }],
  },
  "outbox-and-replay-safety": {
    diagrams: [{ diagram: "outbox-boundary", blockIndex: 5, blockStart: "2. The transactional outbox." }],
  },
  "to-thread": {
    diagrams: [{ diagram: "to-thread-ownership", blockIndex: 0, blockStart: "An asyncio event loop runs one piece of Python" }],
  },
  "tail-latency-and-isolation": {
    diagrams: [{ diagram: "bulkheads", blockIndex: 4, blockStart: "2. The bulkhead pattern." }],
  },
  "cache-creek": {
    diagrams: [{ diagram: "cache-creek-bounds", blockIndex: 0, blockStart: "MISSION: The solar-data provider" }],
  },
  "data-distribution-and-repair": {
    diagrams: [{ diagram: "hash-ring-join", blockIndex: 1, blockStart: "1. Consistent hashing." }],
  },
  "stale-marshal": {
    diagrams: [{ diagram: "fenced-write", blockIndex: 5, blockStart: "3. Fencing tokens." }],
  },
  "last-item": {
    diagrams: [{ diagram: "lock-per-process", blockIndex: 14, blockStart: "7. asyncio.Lock and asyncio.Event." }],
  },
  "service-boundaries": {
    diagrams: [{ diagram: "version-conflict", blockIndex: 1, blockStart: "1. Optimistic concurrency control (OCC)." }],
  },
  taskgroup: {
    diagrams: [{ diagram: "taskgroup-failure", blockIndex: 2, blockStart: "When a child fails:" }],
  },
  "out-of-order": {
    diagrams: [{ diagram: "version-guard", blockIndex: 1, blockStart: "1. Arrival order is not event order." }],
  },
  "sagas-and-clock-skew": {
    diagrams: [{ diagram: "saga-compensation", blockIndex: 1, blockStart: "1. The saga pattern." }],
  },
  "two-version-frontier": {
    diagrams: [{ diagram: "expand-contract", blockIndex: 1, blockStart: "1. Expand and contract." }],
  },
};

const ANCHOR = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const blockText = (block: ContentBlock | undefined) =>
  block && block.type !== "code" ? block.content : undefined;

/** Why a reference doesn't match the lesson, or undefined when it does. */
export function blockRefProblem(blocks: readonly ContentBlock[], ref: BlockRef): string | undefined {
  if (!Number.isInteger(ref.blockIndex) || ref.blockIndex < 0 || ref.blockIndex >= blocks.length) {
    return `block ${ref.blockIndex} is out of range (the lesson has ${blocks.length})`;
  }
  const text = blockText(blocks[ref.blockIndex]);
  if (!ref.blockStart.trim()) return `block ${ref.blockIndex} has an empty blockStart`;
  if (text === undefined || !text.startsWith(ref.blockStart)) {
    return `block ${ref.blockIndex} no longer starts with "${ref.blockStart}"`;
  }
  return undefined;
}

/** Every problem with one lesson's entry; the guard test expects none. */
export function presentationProblems(
  blocks: readonly ContentBlock[],
  entry: Presentation,
  diagramIds: ReadonlySet<string> = new Set(Object.keys(lessonDiagrams))
): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const claim = (id: string) => {
    if (!ANCHOR.test(id)) problems.push(`anchor "${id}" is not kebab-case`);
    if (ids.has(id)) problems.push(`anchor "${id}" is used twice`);
    ids.add(id);
  };
  for (const section of entry.sections ?? []) {
    claim(section.id);
    const problem = blockRefProblem(blocks, section);
    if (problem) problems.push(`section "${section.id}": ${problem}`);
  }
  for (const item of entry.diagrams ?? []) {
    claim(`diagram-${item.diagram}`);
    if (!diagramIds.has(item.diagram)) problems.push(`diagram "${item.diagram}" is not in lessonDiagrams`);
    const problem = blockRefProblem(blocks, item);
    if (problem) problems.push(`diagram "${item.diagram}": ${problem}`);
  }
  return problems;
}

/** "1. Consistent hashing. A ring places…" opens a section titled "Consistent hashing". */
const SECTION_OPENER = /^(\d+)\. (.+?)\.(?: |$)/;

const kebab = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Automatic anchors for a lesson without explicit sections: its numbered
 * section openers. Lessons have no Markdown headings, but 27 of 34 open each
 * section with "N. Title." in a text block.
 */
export function autoSections(blocks: readonly ContentBlock[]): PresentationSection[] {
  const sections: PresentationSection[] = [];
  const used = new Map<string, number>();
  blocks.forEach((block, blockIndex) => {
    if (block.type !== "text") return;
    const match = SECTION_OPENER.exec(block.content);
    if (!match) return;
    const title = match[2];
    const base = kebab(title);
    if (!base) return;
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    sections.push({ id: count === 1 ? base : `${base}-${count}`, title, blockIndex, blockStart: match[0].trimEnd() });
  });
  return sections;
}

export type ResolvedPresentation = {
  sections: PresentationSection[];
  /** Keyed by the block each diagram follows. */
  diagramsAfter: ReadonlyMap<number, readonly PresentationDiagram[]>;
};

/**
 * What the Field Manual renders for a lesson: valid entries only. Anything that
 * doesn't match the current content is dropped (with a warning in
 * development), so the lesson renders exactly as it would without metadata.
 */
export function resolvePresentation(
  slug: string,
  blocks: readonly ContentBlock[],
  registry: Readonly<Record<string, Presentation>> = presentation,
  diagramIds: ReadonlySet<string> = new Set(Object.keys(lessonDiagrams))
): ResolvedPresentation {
  const entry = registry[slug] ?? {};
  const warn = (message: string) => {
    if (import.meta.env?.DEV) console.warn(`[presentation] ${slug}: ${message}`);
  };
  const keep = <T extends BlockRef>(items: readonly T[] | undefined, name: (item: T) => string) =>
    (items ?? []).filter((item) => {
      const problem = blockRefProblem(blocks, item);
      if (problem) warn(`${name(item)} dropped: ${problem}`);
      return !problem;
    });

  const explicit = keep(entry.sections, (section) => `section "${section.id}"`);
  const seen = new Set<string>();
  const sections = (entry.sections ? explicit : autoSections(blocks)).filter((section) => {
    if (!ANCHOR.test(section.id) || seen.has(section.id)) return false;
    seen.add(section.id);
    return true;
  });

  const diagramsAfter = new Map<number, PresentationDiagram[]>();
  for (const item of keep(entry.diagrams, (diagram) => `diagram "${diagram.diagram}"`)) {
    if (!diagramIds.has(item.diagram)) {
      warn(`diagram "${item.diagram}" dropped: not in lessonDiagrams`);
      continue;
    }
    diagramsAfter.set(item.blockIndex, [...(diagramsAfter.get(item.blockIndex) ?? []), item]);
  }
  return { sections, diagramsAfter };
}
