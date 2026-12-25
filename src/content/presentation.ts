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

/** A code block, named by its index and the opening of its source. */
export type CodeRef = {
  blockIndex: number;
  /** The start of the block's code, checked on every use. */
  codeStart: string;
};

/**
 * Two adjacent code blocks shown side by side (stacked on narrow screens).
 * Only the labels are authored, and they must restate what the lesson already
 * says (freeze: no invented diff or claims). Block order never changes.
 */
export type PresentationComparison = CodeRef & {
  /** The start of the following block's code: the comparison's second snippet. */
  secondStart: string;
  labels: readonly [string, string];
};

/** A note on one line of a code block, listed under the code. */
export type PresentationAnnotation = CodeRef & {
  /** 1-based line number. */
  line: number;
  /** The start of that line, without its indent, checked on every use. */
  lineStart: string;
  note: string;
};

/** Marks an existing text block as the definition of a term that it names. */
export type PresentationDefinition = BlockRef & {
  /** Must appear in the block's text as written. */
  term: string;
};

export type Presentation = {
  sections?: readonly PresentationSection[];
  diagrams?: readonly PresentationDiagram[];
  comparisons?: readonly PresentationComparison[];
  annotations?: readonly PresentationAnnotation[];
  definitions?: readonly PresentationDefinition[];
};

/** Labels stay short: a column heading, not commentary. */
export const MAX_LABEL_LENGTH = 40;

export const presentation: Readonly<Record<string, Presentation>> = {
  "circuit-breaker-recovery": {
    diagrams: [{ diagram: "breaker-states", blockIndex: 2, blockStart: "2. Three states and their transitions." }],
  },
  "duplicate-writes": {
    diagrams: [{ diagram: "phantom-post", blockIndex: 2, blockStart: "1. Idempotency and idempotency keys." }],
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
  "isolation-and-invariants": {
    diagrams: [
      { diagram: "report-snapshot", blockIndex: 2, blockStart: "2. Read anomalies." },
      { diagram: "lost-update-ledger", blockIndex: 6, blockStart: "4. The lost update, measured properly." },
    ],
  },
  "transactional-outbox": {
    diagrams: [
      { diagram: "dual-write", blockIndex: 1, blockStart: "1. The dual write." },
      { diagram: "outbox-crash", blockIndex: 7, blockStart: "4. The crash nobody can order away." },
    ],
  },
  "replay-safe-consumers": {
    diagrams: [{ diagram: "ack-timing", blockIndex: 9, blockStart: "5. When to acknowledge." }],
  },
  descriptors: {
    diagrams: [{ diagram: "attribute-lookup", blockIndex: 3, blockStart: "2. Descriptors and precedence." }],
  },
  "pytest-fixtures": {
    diagrams: [{ diagram: "fixture-lifecycle", blockIndex: 3, blockStart: "2. What \"always\" really means." }],
  },
  "outbox-and-replay-safety": {
    diagrams: [{ diagram: "outbox-boundary", blockIndex: 2, blockStart: "1. Two boundaries and a gap." }],
  },
  "to-thread": {
    diagrams: [{ diagram: "to-thread-ownership", blockIndex: 0, blockStart: "The Legacy Ledger." }],
    // From the explanations: async alone is still blocking; to_thread moves the call off the loop.
    comparisons: [
      { blockIndex: 1, codeStart: "import time", secondStart: "import asyncio", labels: ["Async, but still blocking", "Off the loop with to_thread"] },
    ],
  },
  "controlling-downstream-work": {
    diagrams: [{ diagram: "retry-amplification", blockIndex: 1, blockStart: "1. Retry amplification." }],
  },
  "tail-latency-and-isolation": {
    diagrams: [{ diagram: "bulkheads", blockIndex: 4, blockStart: "2. The bulkhead pattern." }],
  },
  "cache-creek": {
    diagrams: [{ diagram: "cache-creek-bounds", blockIndex: 0, blockStart: "MISSION: The solar-data provider" }],
  },
  "fifth-outpost": {
    diagrams: [{ diagram: "hash-ring-join", blockIndex: 4, blockStart: "2. The movement experiment." }],
  },
  "missing-dispatches": {
    diagrams: [{ diagram: "digest-exchange", blockIndex: 1, blockStart: "1. Divergence, and finding it cheaply." }],
  },
  "incomplete-signal": {
    diagrams: [{ diagram: "completeness-report", blockIndex: 1, blockStart: "1. Expected sources come from the contract." }],
  },
  "close-every-gate": {
    diagrams: [{ diagram: "exit-stack-unwind", blockIndex: 1, blockStart: "1. One stack, many resources." }],
  },
  "yesterdays-coordinates": {
    diagrams: [{ diagram: "stale-cached-value", blockIndex: 4, blockStart: "2. Invalidation, and inputs you don't control." }],
  },
  "crowded-claim": {
    diagrams: [{ diagram: "hot-partition", blockIndex: 1, blockStart: "1. Keys, partitions, workers." }],
  },
  "rebuilding-the-bridge": {
    diagrams: [{ diagram: "expand-contract-phases", blockIndex: 4, blockStart: "2. One authoritative column per phase." }],
  },
  "data-distribution-and-repair": {
    diagrams: [{ diagram: "recovery-cycle", blockIndex: 5, blockStart: "2. The recovery contract." }],
  },
  "stale-marshal": {
    diagrams: [{ diagram: "fenced-write", blockIndex: 5, blockStart: "3. Fencing tokens." }],
  },
  "last-item": {
    diagrams: [{ diagram: "lock-per-process", blockIndex: 14, blockStart: "7. asyncio.Lock and asyncio.Event." }],
  },
  "optimistic-concurrency": {
    diagrams: [{ diagram: "version-conflict", blockIndex: 3, blockStart: "2. Write only if nothing changed." }],
  },
  "distributed-tracing": {
    diagrams: [
      { diagram: "span-tree", blockIndex: 2, blockStart: "2. Spans and the trace tree." },
      { diagram: "trace-waterfall", blockIndex: 3, blockStart: "3. Reading a waterfall: inclusive and exclusive time." },
    ],
  },
  taskgroup: {
    diagrams: [{ diagram: "taskgroup-failure", blockIndex: 3, blockStart: "2. When a child fails." }],
  },
  "out-of-order": {
    diagrams: [{ diagram: "version-guard", blockIndex: 1, blockStart: "1. Arrival order is not event order." }],
  },
  "missing-dispatch": {
    diagrams: [{ diagram: "reorder-buffer", blockIndex: 2, blockStart: "2. The heap that stopped the ledger." }],
  },
  "yesterdays-orders": {
    diagrams: [{ diagram: "shared-cached-value", blockIndex: 3, blockStart: "2. A versioned key doesn't freeze the value." }],
  },
  "clocks-disagree": {
    diagrams: [{ diagram: "lamport-messages", blockIndex: 5, blockStart: "3. Lamport clocks." }],
  },
  "find-the-counterexample": {
    diagrams: [
      { diagram: "model-lockstep", blockIndex: 6, blockStart: "3. Transition properties and a reference model." },
    ],
  },
  "preserve-the-contract": {
    diagrams: [{ diagram: "paramspec-flow", blockIndex: 3, blockStart: "2. ParamSpec and TypeVar." }],
  },
  "dispatch-manifest": {
    diagrams: [{ diagram: "boundary-validation", blockIndex: 4, blockStart: "2. Erased at runtime." }],
  },
  "sagas-and-clock-skew": {
    diagrams: [
      { diagram: "saga-compensation", blockIndex: 1, blockStart: "1. No rollback across services." },
      { diagram: "saga-uncertain", blockIndex: 4, blockStart: "3. Definite failure or uncertain outcome." },
    ],
  },
  "request-deadlines": {
    diagrams: [{ diagram: "deadline-budget", blockIndex: 2, blockStart: "1. Timeouts vs deadlines." }],
  },
  "replication-and-quorums": {
    diagrams: [{ diagram: "quorum-overlap", blockIndex: 1, blockStart: "1. Quorum reads and writes." }],
  },
  "late-dispatch": {
    diagrams: [{ diagram: "lag-reorder", blockIndex: 1, blockStart: "1. A lag model you can drive." }],
  },
  "one-truth-many-copies": {
    diagrams: [{ diagram: "history-inversion", blockIndex: 1, blockStart: "1. Intervals and precedence." }],
  },
  "wait-for-the-signal": {
    diagrams: [{ diagram: "condition-recheck", blockIndex: 1, blockStart: "1. What a Condition does." }],
  },
  "ghosts-in-the-registry": {
    diagrams: [{ diagram: "weak-registry", blockIndex: 3, blockStart: "2. weakref.ref and WeakValueDictionary." }],
  },
  "one-contract": {
    diagrams: [{ diagram: "contract-suite", blockIndex: 6, blockStart: "3. Catching the fake." }],
  },
  "poison-messages-and-shedding": {
    diagrams: [{ diagram: "message-outcomes", blockIndex: 0, blockStart: "MISSION: Work gets interrupted" }],
  },
  "two-version-frontier": {
    diagrams: [{ diagram: "expand-contract", blockIndex: 1, blockStart: "1. Expand and contract." }],
  },
  "error-budgets": {
    diagrams: [{ diagram: "burn-rate-windows", blockIndex: 8, blockStart: "5. Two windows, and which spikes still page." }],
  },
  "queue-tracing": {
    diagrams: [{ diagram: "queue-trace-propagation", blockIndex: 1, blockStart: "1. Two kinds of context." }],
  },
  "green-dashboard": {
    diagrams: [
      { diagram: "open-loop-queue", blockIndex: 6, blockStart: "4. Measure from when the work was due." },
      { diagram: "latency-histogram", blockIndex: 8, blockStart: "5. Histograms: counts that add up." },
    ],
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

/** Why a code reference doesn't match the lesson, or undefined when it does. */
export function codeRefProblem(blocks: readonly ContentBlock[], ref: CodeRef): string | undefined {
  if (!Number.isInteger(ref.blockIndex) || ref.blockIndex < 0 || ref.blockIndex >= blocks.length) {
    return `block ${ref.blockIndex} is out of range (the lesson has ${blocks.length})`;
  }
  const block = blocks[ref.blockIndex];
  if (!ref.codeStart.trim()) return `block ${ref.blockIndex} has an empty codeStart`;
  if (block.type !== "code") return `block ${ref.blockIndex} is not a code block`;
  if (!block.code.startsWith(ref.codeStart)) return `block ${ref.blockIndex} no longer starts with "${ref.codeStart}"`;
  return undefined;
}

function comparisonProblem(blocks: readonly ContentBlock[], item: PresentationComparison): string | undefined {
  const first = codeRefProblem(blocks, item);
  if (first) return first;
  const second = codeRefProblem(blocks, { blockIndex: item.blockIndex + 1, codeStart: item.secondStart });
  if (second) return `the next block: ${second}`;
  if (item.labels.length !== 2) return "needs exactly two labels";
  for (const label of item.labels) {
    if (!label.trim()) return "has an empty label";
    if (label.length > MAX_LABEL_LENGTH) return `label "${label}" is longer than ${MAX_LABEL_LENGTH} characters`;
  }
  return undefined;
}

function annotationProblem(blocks: readonly ContentBlock[], item: PresentationAnnotation): string | undefined {
  const problem = codeRefProblem(blocks, item);
  if (problem) return problem;
  const block = blocks[item.blockIndex] as Extract<ContentBlock, { type: "code" }>;
  const lines = block.code.split("\n");
  if (!Number.isInteger(item.line) || item.line < 1 || item.line > lines.length) {
    return `line ${item.line} is out of range (the code has ${lines.length})`;
  }
  if (!item.lineStart.trim() || !lines[item.line - 1].trimStart().startsWith(item.lineStart)) {
    return `line ${item.line} no longer starts with "${item.lineStart}"`;
  }
  if (!item.note.trim()) return `line ${item.line} has an empty note`;
  return undefined;
}

function definitionProblem(blocks: readonly ContentBlock[], item: PresentationDefinition): string | undefined {
  const problem = blockRefProblem(blocks, item);
  if (problem) return problem;
  const block = blocks[item.blockIndex];
  if (block.type !== "text") return `block ${item.blockIndex} is not a text block`;
  if (!item.term.trim() || !block.content.includes(item.term)) return `the block doesn't name "${item.term}"`;
  return undefined;
}

/** Each block takes part in at most one comparison. */
function overlapping(comparisons: readonly PresentationComparison[]): PresentationComparison[] {
  const used = new Set<number>();
  return comparisons.filter((item) => {
    const clash = used.has(item.blockIndex) || used.has(item.blockIndex + 1);
    used.add(item.blockIndex).add(item.blockIndex + 1);
    return clash;
  });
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
  for (const item of entry.comparisons ?? []) {
    const problem = comparisonProblem(blocks, item);
    if (problem) problems.push(`comparison at block ${item.blockIndex}: ${problem}`);
  }
  for (const item of overlapping(entry.comparisons ?? [])) {
    problems.push(`comparison at block ${item.blockIndex}: overlaps another comparison`);
  }
  for (const item of entry.annotations ?? []) {
    const problem = annotationProblem(blocks, item);
    if (problem) problems.push(`annotation on block ${item.blockIndex}: ${problem}`);
  }
  const annotated = new Set<string>();
  for (const item of entry.annotations ?? []) {
    const key = `${item.blockIndex}:${item.line}`;
    if (annotated.has(key)) problems.push(`annotation on block ${item.blockIndex}: line ${item.line} is annotated twice`);
    annotated.add(key);
  }
  for (const item of entry.definitions ?? []) {
    const problem = definitionProblem(blocks, item);
    if (problem) problems.push(`definition of "${item.term}": ${problem}`);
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
  /** Keyed by the comparison's first block. */
  comparisons: ReadonlyMap<number, PresentationComparison>;
  /** Keyed by code block, in line order. */
  annotations: ReadonlyMap<number, readonly PresentationAnnotation[]>;
  /** Keyed by text block. */
  definitions: ReadonlyMap<number, PresentationDefinition>;
};

/** A lesson with no presentation metadata: it renders exactly as written. */
export const NO_PRESENTATION: ResolvedPresentation = {
  sections: [],
  diagramsAfter: new Map(),
  comparisons: new Map(),
  annotations: new Map(),
  definitions: new Map(),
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

  const validComparisons = (entry.comparisons ?? []).filter((item) => {
    const problem = comparisonProblem(blocks, item);
    if (problem) warn(`comparison at block ${item.blockIndex} dropped: ${problem}`);
    return !problem;
  });
  const clashing = new Set(overlapping(validComparisons));
  const comparisons = new Map<number, PresentationComparison>();
  for (const item of validComparisons) {
    if (clashing.has(item)) {
      warn(`comparison at block ${item.blockIndex} dropped: overlaps another comparison`);
      continue;
    }
    comparisons.set(item.blockIndex, item);
  }

  const annotations = new Map<number, PresentationAnnotation[]>();
  for (const item of entry.annotations ?? []) {
    const problem = annotationProblem(blocks, item);
    const list = annotations.get(item.blockIndex) ?? [];
    if (problem || list.some((other) => other.line === item.line)) {
      warn(`annotation on block ${item.blockIndex} dropped: ${problem ?? `line ${item.line} is annotated twice`}`);
      continue;
    }
    annotations.set(item.blockIndex, [...list, item].sort((a, b) => a.line - b.line));
  }

  const definitions = new Map<number, PresentationDefinition>();
  for (const item of entry.definitions ?? []) {
    const problem = definitionProblem(blocks, item) ?? (definitions.has(item.blockIndex) ? "the block already defines a term" : undefined);
    if (problem) {
      warn(`definition of "${item.term}" dropped: ${problem}`);
      continue;
    }
    definitions.set(item.blockIndex, item);
  }

  return { sections, diagramsAfter, comparisons, annotations, definitions };
}
