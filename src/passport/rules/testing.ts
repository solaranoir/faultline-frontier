// Test helpers for the evaluator (issue 118). Imported only by tests.

import type { EvidenceIndex } from "../evidence";
import { canonicalId } from "../evidence/identity";
import type { EvidenceRecord, Outcome, SourceKind, Verification } from "../evidence/types";

const VERIFICATION: Readonly<Record<SourceKind, Verification>> = {
  lesson: "recorded-completion",
  simulation: "recorded-completion",
  quiz: "automated-assessment",
  challenge: "automated-assessment",
  "expedition-run": "automated-assessment",
  "lab-run": "experiment-replay",
  "lab-comparison": "experiment-replay",
  reflection: "self-report",
};

export const AT = "2027-03-01T00:00:00.000Z";

type Options = { version?: string; attempt?: string; at?: string } & Partial<Pick<EvidenceRecord, "origin" | "verification" | "integrity" | "warmUp">>;

/** A native, validated record of the given source, unless the options say otherwise. */
export function record(kind: SourceKind, id: string, outcome: Outcome, options: Options = {}): EvidenceRecord {
  const { version, attempt, at = AT, ...rest } = options;
  const source = { kind, id, ...(version ? { version } : {}), ...(attempt ? { attempt } : {}) };
  return {
    id: canonicalId(source),
    schemaVersion: 1,
    source,
    origin: "native",
    verification: VERIFICATION[kind],
    integrity: "validated",
    recordedAt: at,
    outcome,
    ...rest,
  };
}

export const lesson = (slug: string, options?: Options) => record("lesson", slug, { kind: "completion" }, options);

export const quiz = (slug: string, items: Record<string, "passed" | "failed">, options: Options = {}) =>
  record("quiz", slug, { kind: "assessment", passed: true, score: 1, items }, { attempt: "q1", ...options });

export const challenge = (slug: string, passed: boolean, items: Record<string, "passed" | "failed"> = {}, options: Options = {}) =>
  record("challenge", slug, { kind: "assessment", passed, score: passed ? 1 : 0, items }, { attempt: "c1", ...options });

type Run = Partial<Extract<Outcome, { kind: "experiment" }>>;

export const labRun = (slug: string, run: Run = {}, options: Options = {}) =>
  record(
    "lab-run",
    slug,
    { kind: "experiment", labId: `${slug}-lab`, termination: "completed", seed: 1, controls: {}, goals: { a: "met", b: "met" }, ...run },
    { version: "model@1", attempt: "r1", ...options },
  );

export const index = (records: EvidenceRecord[], extra: Partial<Extract<EvidenceIndex, { status: "known" }>> = {}): EvidenceIndex => ({
  status: "known",
  records,
  quarantined: [],
  suppressed: [],
  truncated: false,
  ...extra,
});

/** A seeded shuffle (mulberry32), so property tests are reproducible. */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
