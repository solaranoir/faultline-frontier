import type { GoalOutcome } from "../../engine/goals";
import type { AssertionOutcome } from "../../engine/records/execute";

/**
 * The passport's normalized evidence (7.6, issue 117), following the kit's
 * EVIDENCE-PROVENANCE contract. Evidence is derived from progress by
 * read-only adapters, never copied (decision issue 365, item 2); only
 * reflections live in the passport's own ledger.
 */

/** Where a record came from. Only the native adapters assign `native`. */
export type Origin = "native" | "imported" | "reflection";

/** How it was established. */
export type Verification = "recorded-completion" | "automated-assessment" | "experiment-replay" | "self-report";

/**
 * Whether it can be relied on. `validated`: read from this browser's own
 * records and matched to current content. `unverified`: imported or
 * self-reported. `unavailable`: its source no longer exists (a removed lab).
 * `invalidated`: ruled out, for example by a conflict.
 */
export type Integrity = "validated" | "unverified" | "invalidated" | "unavailable";

export type SourceKind =
  | "lesson"
  | "simulation"
  | "quiz"
  | "challenge"
  | "lab-run"
  | "lab-comparison"
  | "expedition-run"
  | "reflection";

/** A source's canonical identity: never its display title. */
export type SourceRef = {
  kind: SourceKind;
  /** The lesson slug; the expedition slug for expedition runs; the reflection's id. */
  id: string;
  /** The content version when the source records one: a lab's `model@version`, an expedition's fingerprint. */
  version?: string;
  /**
   * The attempt or run id. Older records without one can't be told apart, so
   * they share one conservative record per source: the attempt is then absent,
   * or `stage:<stageId>` for an expedition, whose stages are separate sources.
   */
  attempt?: string;
};

/** A quiz question, challenge test or expedition test. Skipped tests and unanswered detail are left out. */
export type ItemOutcome = "passed" | "failed";

export type Outcome =
  | { kind: "completion" }
  | {
      kind: "assessment";
      passed: boolean;
      score?: number;
      /** By question or test id; absent when the attempt kept no per-item detail. */
      items?: Record<string, ItemOutcome>;
      /** The expedition stage a run verified. */
      stage?: string;
    }
  | {
      kind: "experiment";
      labId: string;
      /** Cancelled runs are never saved; budget-exhausted and errored runs can't satisfy completed-run rules. */
      termination: "completed" | "budget-exhausted" | "error";
      /** Seed and controls are absent only in an imported summary export (decision issue 383, item 3). */
      seed?: number;
      controls?: Record<string, number | string>;
      goals: Record<string, GoalOutcome>;
      /** By assertion id; absent for older runs and labs without assertions. */
      assertions?: Record<string, AssertionOutcome>;
      workload?: string;
    }
  | {
      kind: "comparison";
      labId: string;
      /** The evidence ids of the earlier run that missed a goal and the later one that met them all. */
      before: string;
      after: string;
    }
  | { kind: "reflection"; text: string; about?: string };

export type EvidenceRecord = {
  /** The canonical key (`canonicalId`): unique per source kind, id, version and attempt. */
  id: string;
  schemaVersion: 1;
  source: SourceRef;
  origin: Origin;
  verification: Verification;
  integrity: Integrity;
  /** When it happened, if known. */
  observedAt?: string;
  /** When it was recorded. Derived evidence was recorded when it happened. */
  recordedAt: string;
  outcome: Outcome;
  /** A runner-graded attempt at an optional warm-up challenge (issue 158): never required for an award. */
  warmUp?: true;
};

/** Kit budget (DESIGN-FREEZE, Scope): evidence records in one index. */
export const MAX_EVIDENCE_RECORDS = 10_000;
