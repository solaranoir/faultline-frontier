import { describe, expect, it } from "vitest";

import { itemTitle, lessonTitle } from "../components/log/log-copy";
import { conceptMap } from "../content/concept-map";
import { practiceCatalog } from "../mastery/catalog";
import { collectEvidence } from "../mastery/evidence";
import { deriveMastery } from "../mastery/mastery";
import { deriveMistakes, isOpen } from "../mastery/mistakes";
import { recommendPractice } from "../mastery/practice";
import type { CompletedExpeditionRun } from "../schemas/expedition-run";
import { applyToProgress, recordsFrom, validRecords, withIds } from "../sync/records";
import { expeditionRunRecord, expeditionStages, passedStages } from "./expedition-progress";
import { loadProgress, PROGRESS_STORAGE_KEY, saveProgress } from "./progress-storage";
import { MAX_DETAILED_ATTEMPTS, MAX_EXPEDITION_RUNS, ProgressSchema, type ExpeditionRun, type Progress } from "./progress-schema";

// Expedition results in progress, mastery, the log and sync (#180).
const V1 = "a".repeat(64);
const V2 = "b".repeat(64);
const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString();
const NOW = new Date("2027-06-01T00:00:00Z");

const run = (stageId: string, passed: boolean, minute: number, tests: ExpeditionRun["tests"], version = V1): ExpeditionRun => ({
  stageId,
  version,
  passed,
  verdict: passed ? "accepted" : "rejected",
  completedAt: at(minute),
  tests,
});

const withRuns = (runs: ExpeditionRun[], base: Progress = { version: 1, lessons: {} }): Progress => ({
  ...base,
  expeditions: { "land-office": { runs } },
});

describe("expedition progress", () => {
  it("loads a save from before expeditions unchanged (migration)", () => {
    const before = {
      version: 1,
      lessons: {
        "stale-marshal": {
          lessonCompletedAt: at(0),
          quizAttempts: [{ score: 80, passed: true, completedAt: at(1) }],
          challengeAttempts: [{ score: 100, passed: true, verdict: "accepted", completedAt: at(2) }],
        },
      },
    };
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(before));
    expect(loadProgress()).toEqual(before);
    localStorage.clear();
  });

  it("round-trips runs, keeping the most recent ones and their latest detail", () => {
    const runs = Array.from({ length: MAX_EXPEDITION_RUNS + 5 }, (_, i) => run("stage-1-office", false, i, { office_files_a_claim: "failed" }));
    saveProgress(withRuns(runs));
    const loaded = loadProgress().expeditions!["land-office"].runs;
    expect(loaded).toHaveLength(MAX_EXPEDITION_RUNS);
    expect(loaded[0].completedAt).toBe(at(5));
    expect(loaded.filter((r) => r.tests).length).toBe(MAX_DETAILED_ATTEMPTS);
    localStorage.clear();
  });

  it("records outcomes by test, never files", () => {
    const graded = {
      runId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      expeditionId: "expedition-land-office",
      stageId: "stage-2-ledger",
      expeditionVersion: 1,
      createdAt: at(0),
      status: "completed",
      completedAt: at(1),
      verdict: "rejected",
      tests: [
        { testId: "office_files_a_claim", stageId: "stage-1-office", visibility: "public", outcome: "passed", durationMs: 3 },
        { testId: "ledger_key_reused_for_another_plot", stageId: "stage-2-ledger", visibility: "hidden", outcome: "failed" },
      ],
      output: { stdout: "secret = 1", stderr: "", truncated: false },
      limits: { timeLimitSeconds: 60, memoryLimitMb: 512 },
    } satisfies CompletedExpeditionRun;
    const record = expeditionRunRecord(graded, V1);
    expect(record).toEqual({
      stageId: "stage-2-ledger",
      version: V1,
      passed: false,
      verdict: "rejected",
      completedAt: at(1),
      tests: { office_files_a_claim: "passed", ledger_key_reused_for_another_plot: "failed" },
    });
    expect(ProgressSchema.parse(withRuns([record])).expeditions!["land-office"].runs[0]).toEqual(record);
  });

  it("knows which stages passed, for a content version or any", () => {
    const progress = withRuns([
      run("stage-2-ledger", true, 2, {}),
      run("stage-1-office", true, 1, {}, V2),
      run("stage-3-rush", false, 3, {}),
    ]);
    expect(expeditionStages("land-office")).toEqual(["stage-1-office", "stage-2-ledger", "stage-3-rush", "stage-4-fire"]);
    expect(passedStages(progress, "land-office")).toEqual(["stage-1-office", "stage-2-ledger"]);
    expect(passedStages(progress, "land-office", V1)).toEqual(["stage-2-ledger"]);
    expect(passedStages(progress, "unknown")).toEqual([]);
  });
});

describe("expedition evidence", () => {
  // A quiz question that assesses C-PF-01 (idempotency), which ledger_retry_is_idempotent also assesses.
  const [slug, question] = Object.entries(conceptMap)
    .flatMap(([s, m]) => Object.entries(m.quiz).map(([q, ids]) => [s, q, ids] as const))
    .find(([, , ids]) => ids.includes("C-PF-01"))!;

  const quiz = (minute: number): Progress => ({
    version: 1,
    lessons: {
      [slug]: { quizAttempts: [{ score: 100, passed: true, completedAt: at(minute), answers: { [question]: { chosen: ["a"], correct: true } } }], challengeAttempts: [] },
    },
  });

  it("counts passed expedition tests as practical work, and skipped ones not at all", () => {
    const progress = withRuns(
      [run("stage-2-ledger", true, 5, { ledger_retry_is_idempotent: "passed", ledger_keeps_claims: "skipped" })],
      quiz(1)
    );
    const evidence = collectEvidence(progress);
    expect(evidence.filter((e) => e.kind === "expedition").map((e) => e.itemId)).toEqual(["ledger_retry_is_idempotent"]);
    const pf01 = deriveMastery(evidence, conceptMap, NOW).find((m) => m.conceptId === "C-PF-01")!;
    expect(pf01.state).toBe("demonstrated");
    expect(pf01.because.practical?.kind).toBe("expedition");
  });

  it("turns a failed expedition test into a mistake that points back at the expedition", () => {
    const progress = withRuns([run("stage-3-rush", false, 5, { rush_no_lost_or_double_claims: "failed" })]);
    const evidence = collectEvidence(progress);
    const mistakes = deriveMistakes(evidence);
    expect(mistakes.filter(isOpen).map((m) => m.itemId)).toEqual(["rush_no_lost_or_double_claims"]);
    const [top] = recommendPractice({
      mastery: deriveMastery(evidence, conceptMap, NOW),
      mistakes,
      progress,
      catalog: practiceCatalog,
      conceptMap,
    });
    expect(top.activity).toEqual({ slug: "land-office", kind: "expedition", path: "/expeditions/land-office" });
    // A hidden test stays unnamed, as on the expedition's results.
    expect(itemTitle("land-office", "expedition", "rush_no_lost_or_double_claims")).toBe("A hidden test");
    expect(itemTitle("land-office", "expedition", "rush_threads_one_winner")).toBe("Threads racing");
    expect(lessonTitle("land-office", "expedition")).toBe("The Land Office Rush");
  });
});

describe("expedition runs sync", () => {
  it("get IDs, travel as expedition-run records, and merge into expeditions, not lessons", () => {
    const local = withIds(withRuns([run("stage-1-office", true, 1, { office_files_a_claim: "passed" })]));
    const [ownRun] = local.expeditions!["land-office"].runs;
    expect(ownRun.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(withIds(local)).toBe(local);

    const records = recordsFrom(local, null);
    expect(records).toEqual([{ kind: "expedition-run", slug: "land-office", body: ownRun }]);

    // Another device: it gets the run, through the same checks as a pull.
    const pulled = validRecords(JSON.parse(JSON.stringify(records)));
    expect(pulled.skipped).toBe(0);
    const other = applyToProgress({ version: 1, lessons: {} }, pulled.records);
    expect(other).toEqual({ version: 1, lessons: {}, expeditions: { "land-office": { runs: [ownRun] } } });
    // Applying it again changes nothing.
    expect(applyToProgress(other, pulled.records)).toEqual(other);
  });
});
