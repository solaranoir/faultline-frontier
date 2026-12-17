import { describe, expect, it } from "vitest";

import { EMPTY_PROGRESS } from "../../progress/progress-schema";
import { buildEvidenceIndex } from "../evidence";
import { trusted } from "../rules/evaluate";
import { AT, challenge, labRun, lesson, quiz } from "../rules/testing";
import { deleteEvidence, emptyLedger, recordAward, type Award, type Ledger } from "../persistence/ledger";
import { createLedgerRepository, type LedgerRepository } from "../persistence/repository";
import { buildExport, DEFAULT_EXPORT_OPTIONS, exportJson, fieldPaths, MAX_IMPORT_BYTES, type Envelope, type ExportOptions } from "./envelope";
import { commitImport, previewImport, readImportFile, type ParsedFile } from "./import";
import { escapeMarkdown, portfolioMarkdown } from "./markdown";

class MemoryStorage implements Storage {
  data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

const repository = (): LedgerRepository => createLedgerRepository({ storage: new MemoryStorage(), events: undefined });
const bytes = (value: unknown) => new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));
const noIndex = { records: [], quarantined: [], suppressed: [] };

const REFLECTION = { id: "00000000-0000-4000-8000-000000000001", text: "<script>alert(1)</script> **bold** [link](https://example.com)", createdAt: AT };

const records = [
  lesson("circuit-breaker-recovery"),
  quiz("circuit-breaker-recovery", { q1: "passed", q2: "failed" }),
  challenge("circuit-breaker-recovery", true, { t1: "passed" }),
  labRun("circuit-breaker-recovery", { seed: 42, controls: { servers: 2 }, assertions: { a1: "passed" }, workload: "steady" }),
];

const nativeAward = (ids: string[]): Omit<Award, "id" | "affected" | "redacted"> => ({
  kind: "qualification",
  definitionId: "Q-BR-001",
  version: 1,
  digest: "a".repeat(64),
  recordedAt: AT,
  evidenceIds: ids,
  snapshot: { rules: { root: "satisfied" }, relies: [] },
  origin: "native",
});

const sourceLedger = (): Ledger => ({
  ...recordAward(emptyLedger(), nativeAward([records[0].id, records[1].id])),
  reflections: [REFLECTION],
});

const exported = (options: Partial<ExportOptions> = {}) => buildExport(records, sourceLedger(), { ...DEFAULT_EXPORT_OPTIONS, ...options }, AT);

const parse = (envelope: Envelope | Record<string, unknown>): ParsedFile => {
  const result = readImportFile(bytes(exportJson(envelope as Envelope)));
  if (!result.ok) throw new Error(`rejected: ${JSON.stringify(result.rejection)}`);
  return result.file;
};

describe("reading an import file (P6-07-03)", () => {
  it("rejects a file over 10 MiB before parsing it", () => {
    // Not JSON at all: a parse would fail differently.
    expect(readImportFile(new Uint8Array(MAX_IMPORT_BYTES + 1))).toEqual({ ok: false, rejection: { reason: "too-large" } });
  });

  it("rejects text that isn't UTF-8 JSON", () => {
    expect(readImportFile(bytes("{nope"))).toMatchObject({ rejection: { reason: "not-json" } });
    expect(readImportFile(new Uint8Array([0x7b, 0xff, 0x7d]))).toMatchObject({ rejection: { reason: "not-json" } });
  });

  it("rejects nesting deeper than 12 before validating anything", () => {
    let deep: unknown = 1;
    for (let level = 0; level < 13; level++) deep = [deep];
    expect(readImportFile(bytes({ ...exported(), evidence: [deep] }))).toMatchObject({ rejection: { reason: "too-deep" } });
    let twelve: unknown = 1;
    for (let level = 0; level < 10; level++) twelve = [twelve];
    // Twelve levels in all (the file, its evidence list, ten more) is allowed by the bound; the schema then refuses it.
    expect(readImportFile(bytes({ ...exported(), evidence: [twelve] }))).toMatchObject({ rejection: { reason: "malformed" } });
  });

  it("rejects more than 10,000 records before validating them", () => {
    expect(readImportFile(bytes({ ...exported(), evidence: Array.from({ length: 10_001 }, () => 0) }))).toMatchObject({
      rejection: { reason: "too-many-records" },
    });
  });

  it("rejects other files, unsupported versions and malformed passports", () => {
    expect(readImportFile(bytes({ progress: {} }))).toMatchObject({ rejection: { reason: "not-a-passport" } });
    expect(readImportFile(bytes([]))).toMatchObject({ rejection: { reason: "not-a-passport" } });
    expect(readImportFile(bytes({ ...exported(), schemaVersion: 2 }))).toMatchObject({ rejection: { reason: "unsupported-version", version: 2 } });
    const withField = { ...exported(), evidence: [{ ...records[0], href: "javascript:alert(1)" }] };
    expect(readImportFile(bytes(withField))).toMatchObject({ rejection: { reason: "malformed" } });
    const wrongId = { ...exported(), evidence: [{ ...records[0], id: "lesson:someone-else::" }] };
    expect(readImportFile(bytes(wrongId))).toMatchObject({ rejection: { reason: "malformed" } });
    const proto = `{"__proto__":{"polluted":true},${exportJson(exported()).slice(1)}`;
    expect(readImportFile(bytes(proto))).toMatchObject({ rejection: { reason: "malformed" } });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("rejects an award citing evidence the file doesn't hold, or an award it doesn't hold", () => {
    const envelope = exported();
    expect(readImportFile(bytes({ ...envelope, evidence: envelope.evidence.slice(2) }))).toMatchObject({ rejection: { reason: "broken-reference" } });
    const relying = { ...envelope.awards[0], snapshot: { rules: {}, relies: ["C-BR-01@1/applied"] } };
    expect(readImportFile(bytes({ ...envelope, awards: [relying] }))).toMatchObject({ rejection: { reason: "broken-reference" } });
  });

  it("skips records written by a newer release and says how many", () => {
    const envelope = exported();
    const file = parse({ ...envelope, evidence: [...envelope.evidence, { ...envelope.evidence[0], schemaVersion: 2, future: true }] });
    expect(file.unsupported).toBe(1);
    expect(file.envelope.evidence).toHaveLength(records.length);
  });
});

describe("import preview and commit (P6-07-03, -04)", () => {
  it("labels every imported record imported and unverified, and none of it counts", () => {
    const preview = previewImport(emptyLedger(), noIndex, parse(exported({ details: true })));
    expect(preview.evidence.additions).toHaveLength(records.length);
    for (const record of preview.evidence.additions) {
      expect(record).toMatchObject({ origin: "imported", integrity: "unverified" });
      expect(trusted(record)).toBe(false);
    }
    expect(preview.awards.additions).toEqual([expect.objectContaining({ id: "Q-BR-001@1", origin: "imported" })]);
  });

  it("skips exact duplicates and quarantines conflicts, leaving native evidence as it was", () => {
    const changed = { ...records[1], outcome: { kind: "assessment" as const, passed: false, score: 0, items: { q1: "failed" as const } } };
    const envelope = { ...exported({ details: true }), evidence: [records[0], changed], awards: [] };
    const preview = previewImport(emptyLedger(), { ...noIndex, records }, parse(envelope));
    expect(preview.evidence.additions).toEqual([]);
    expect(preview.evidence.duplicates).toEqual([records[0].id]);
    expect(preview.evidence.conflicts).toEqual([{ id: records[1].id, candidates: [records[1], expect.objectContaining({ origin: "imported" })] }]);
  });

  it("treats a summary export of this browser's own evidence as duplicates, not conflicts", () => {
    const preview = previewImport(sourceLedger(), { ...noIndex, records }, parse(exported()));
    expect(preview.evidence.duplicates).toHaveLength(records.length);
    expect(preview.evidence.conflicts).toEqual([]);
    // The native award stands; the file's copy of it is a duplicate.
    expect(preview.awards).toEqual({ additions: [], duplicates: ["Q-BR-001@1"], conflicts: [] });
    expect(preview.empty).toBe(true);
  });

  it("doesn't bring back evidence deleted here", () => {
    const ledger = deleteEvidence(emptyLedger(), records[0].id, AT);
    const preview = previewImport(ledger, noIndex, parse(exported()));
    expect(preview.evidence.deleted).toEqual([records[0].id]);
    expect(preview.evidence.additions.map((record) => record.id)).not.toContain(records[0].id);
  });

  it("commits all of a preview at once, then the same file changes nothing", () => {
    const repo = repository();
    const file = parse(exported({ reflections: true }));
    const preview = previewImport(repo.read(), noIndex, file);
    expect(commitImport(repo, noIndex, file, preview)).toEqual({ ok: true, ledger: expect.anything() });
    const ledger = repo.read();
    expect(ledger.imported).toHaveLength(records.length);
    expect(ledger.importedAwards).toHaveLength(1);
    expect(ledger.awards).toEqual([]);
    expect(ledger.reflections).toEqual([REFLECTION]);
    expect(previewImport(ledger, noIndex, file).empty).toBe(true);
  });

  it("rejects a stale preview: the ledger or the evidence changed since", () => {
    const repo = repository();
    const file = parse(exported());
    const preview = previewImport(repo.read(), noIndex, file);
    repo.commit(0, (ledger) => recordAward(ledger, { ...nativeAward([]), definitionId: "Q-PF-001" }));
    expect(commitImport(repo, noIndex, file, preview)).toEqual({ ok: false, reason: "stale" });

    const other = repository();
    const before = previewImport(other.read(), noIndex, file);
    // Progress gained a record the file also holds: the preview no longer says what would happen.
    expect(commitImport(other, { ...noIndex, records: [records[0]] }, file, before)).toEqual({ ok: false, reason: "stale" });
    expect(other.read().imported).toEqual([]);
  });

  it("writes nothing when the result wouldn't fit the ledger's budget", () => {
    const repo = repository();
    const many = Array.from({ length: 400 }, (_, n) => ({ ...REFLECTION, id: `00000000-0000-4000-8000-${String(n + 10).padStart(12, "0")}`, text: "x".repeat(3_000) }));
    const file = parse({ ...exported({ reflections: true }), reflections: many });
    const preview = previewImport(repo.read(), noIndex, file);
    expect(preview.fits).toBe(false);
    expect(commitImport(repo, noIndex, file, preview)).toEqual({ ok: false, reason: "budget" });
    expect(repo.read()).toEqual(emptyLedger());
  });

  it("keeps imported evidence out of the index where native evidence holds the same identity", () => {
    const imported = previewImport(emptyLedger(), noIndex, parse(exported({ details: true }))).evidence.additions;
    const ledger: Ledger = { ...emptyLedger(), imported };
    const index = buildEvidenceIndex(EMPTY_PROGRESS, "loaded", ledger);
    expect(index.status === "known" && index.records.every((record) => record.origin === "imported")).toBe(true);
    // Deleting an imported record removes it outright: no tombstone.
    const after = deleteEvidence(ledger, imported[0].id, AT);
    expect(after.imported).toHaveLength(imported.length - 1);
    expect(after.suppressions).toEqual([]);
  });
});

describe("round trip (acceptance)", () => {
  it("keeps provenance restrictions: imported stays imported, never native, through export and import again", () => {
    const repoB = repository();
    const first = parse(exported({ details: true }));
    commitImport(repoB, noIndex, first, previewImport(repoB.read(), noIndex, first));
    const ledgerB = repoB.read();
    const indexB = buildEvidenceIndex(EMPTY_PROGRESS, "loaded", ledgerB);
    if (indexB.status !== "known") throw new Error("unknown");
    const again = buildExport(indexB.records, ledgerB, { ...DEFAULT_EXPORT_OPTIONS, details: true }, AT);
    expect(again.evidence.every((record) => record.origin === "imported" && record.integrity === "unverified")).toBe(true);
    expect(again.awards.every((award) => award.origin === "imported")).toBe(true);

    const repoC = repository();
    const second = parse(again);
    const preview = previewImport(repoC.read(), noIndex, second);
    expect(preview.evidence.additions.every((record) => record.origin === "imported" && !trusted(record))).toBe(true);
    expect(commitImport(repoC, noIndex, second, preview).ok).toBe(true);
    expect(repoC.read().awards).toEqual([]);
  });
});

describe("selective export and privacy preview (P6-07-05, -10)", () => {
  it("leaves out name, reflections and details by default", () => {
    const envelope = exported();
    const paths = [...fieldPaths(envelope).keys()];
    expect(envelope.contents).toEqual({ reflections: false, details: false, identity: false });
    expect(paths.some((path) => path.startsWith("identity") || path.startsWith("reflections"))).toBe(false);
    for (const detail of ["outcome.items", "outcome.seed", "outcome.controls", "outcome.assertions", "outcome.workload"]) {
      expect(paths.some((path) => path.includes(detail)), detail).toBe(false);
    }
    expect(exportJson(envelope)).not.toContain(REFLECTION.text.slice(0, 10));
  });

  it("includes exactly what was chosen", () => {
    const envelope = exported({ reflections: true, details: true, name: "  A. Learner  " });
    expect(envelope.identity).toEqual({ name: "A. Learner" });
    expect(envelope.reflections).toEqual([REFLECTION]);
    expect(fieldPaths(envelope).has("evidence[].outcome.seed")).toBe(true);
  });

  it("never writes the sync learner id or recovery code, whatever is chosen", () => {
    const json = exportJson(exported({ reflections: true, details: true, name: "x" }));
    expect(json).not.toMatch(/learnerId|"secret"|recoveryCode/i);
  });

  it("previews exactly the fields the file holds", () => {
    for (const options of [{}, { reflections: true }, { details: true, name: "Sam" }]) {
      const envelope = exported(options);
      expect(fieldPaths(JSON.parse(exportJson(envelope)))).toEqual(fieldPaths(envelope));
    }
  });

  it("keeps an award's references only to evidence that travels with it", () => {
    const ledger = recordAward(emptyLedger(), nativeAward([records[0].id, "lesson:gone::"]));
    const envelope = buildExport(records, ledger, DEFAULT_EXPORT_OPTIONS, AT);
    expect(envelope.awards[0]).toMatchObject({ evidenceIds: [records[0].id], redacted: 1 });
    expect(readImportFile(bytes(exportJson(envelope))).ok).toBe(true);
  });
});

describe("Markdown portfolio (P6-07-06)", () => {
  const portfolio = {
    exportedAt: AT,
    qualifications: [{ title: "Resilience <b>Engineering</b>", detail: ["definition version 1", "Draft: not yet earnable"] }],
    competencies: [],
    experiments: [],
    expeditions: [],
  };

  it("keeps its headings in a stable order, whatever is empty", () => {
    const headings = portfolioMarkdown(portfolio)
      .split("\n")
      .filter((line) => line.startsWith("#"));
    expect(headings).toEqual(["# Faultline Frontier engineering portfolio", "## Qualifications", "## Competencies", "## Experiments", "## Expeditions"]);
  });

  it("escapes user text: HTML and Markdown in a reflection show as written", () => {
    const markdown = portfolioMarkdown({ ...portfolio, name: "# Not a heading", reflections: [{ text: `${REFLECTION.text}\n# heading?\n1. list?`, detail: [AT] }] });
    expect(markdown).not.toContain("<script>");
    expect(markdown).toContain("\\<script\\>alert(1)\\</script\\>");
    expect(markdown).toContain("\\*\\*bold\\*\\*");
    expect(markdown).toContain("\\[link\\](https://example.com)");
    expect(markdown).toContain("\\# heading?");
    expect(markdown).toContain("1\\. list?");
    expect(markdown).toContain("Prepared for: \\# Not a heading");
    expect(markdown).toContain("Resilience \\<b\\>Engineering\\</b\\>");
  });

  it("leaves ordinary text readable", () => {
    expect(escapeMarkdown("Circuit-breaker recovery: it's 50% done (mostly).")).toBe("Circuit-breaker recovery: it's 50% done (mostly).");
  });
});
