import { describe, expect, it } from "vitest";

import { labsByLesson } from "../../content/labs";
import type { LabRun, Progress } from "../../progress/progress-schema";
import { assessmentEvidence, comparisonEvidence, completionEvidence, expeditionEvidence, labEvidence } from "./adapters";
import { canonicalId } from "./identity";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const at = (minute: number) => new Date(Date.UTC(2027, 2, 1, 0, minute)).toISOString();
const FINGERPRINT = "a".repeat(64);

const stampede = labsByLesson["recovery-stampede"];
const run = (n: number, over: Partial<LabRun> = {}): LabRun => ({
  id: id(n),
  labId: stampede.id,
  model: stampede.model,
  seed: stampede.seed,
  controls: { halfOpen: "naive" },
  status: "completed",
  goals: { "ends-closed": "not-met", "no-crashes": "not-met" },
  traceHash: "0123abcd",
  workload: "feedf00d",
  completedAt: at(n),
  ...over,
});
const fixed: Partial<LabRun> = { controls: { halfOpen: "bounded" }, goals: { "ends-closed": "met", "no-crashes": "met" } };

const progressWith = (lessons: Progress["lessons"], expeditions?: Progress["expeditions"]): Progress => ({
  version: 1,
  lessons,
  ...(expeditions ? { expeditions } : {}),
});

describe("completion adapter (P6-04-01)", () => {
  it("records lesson and simulation completion as participation", () => {
    const records = completionEvidence(
      progressWith({ "recovery-stampede": { lessonCompletedAt: at(1), simulationCompletedAt: at(2), quizAttempts: [], challengeAttempts: [] } }),
    );
    expect(records.map((r) => [r.source.kind, r.verification, r.integrity, r.origin, r.observedAt])).toEqual([
      ["lesson", "recorded-completion", "validated", "native", at(1)],
      ["simulation", "recorded-completion", "validated", "native", at(2)],
    ]);
    expect(records[0].id).toBe(canonicalId({ kind: "lesson", id: "recovery-stampede" }));
  });

  it("marks a lesson the content no longer has unavailable", () => {
    const [record] = completionEvidence(progressWith({ "retired-lesson": { lessonCompletedAt: at(1), quizAttempts: [], challengeAttempts: [] } }));
    expect(record.integrity).toBe("unavailable");
  });

  it("reports nothing for nothing done: missing data is unknown, not failed", () => {
    expect(completionEvidence(progressWith({ "recovery-stampede": { quizAttempts: [], challengeAttempts: [] } }))).toEqual([]);
  });
});

describe("assessment adapter (P6-04-02)", () => {
  it("keeps every quiz answer and challenge test by id, dropping skipped tests", () => {
    const records = assessmentEvidence(
      progressWith({
        "recovery-stampede": {
          quizAttempts: [{ id: id(1), score: 50, passed: false, completedAt: at(1), answers: { q1: { chosen: ["a"], correct: true }, q2: { chosen: [], correct: false } } }],
          challengeAttempts: [
            { id: id(2), score: 50, passed: false, verdict: "rejected", completedAt: at(2), tests: { t1: "passed", t2: "error", t3: "skipped" } },
          ],
        },
      }),
    );
    expect(records.map((r) => [r.source, r.verification, r.outcome])).toEqual([
      [{ kind: "quiz", id: "recovery-stampede", attempt: id(1) }, "automated-assessment", { kind: "assessment", passed: false, score: 50, items: { q1: "passed", q2: "failed" } }],
      [{ kind: "challenge", id: "recovery-stampede", attempt: id(2) }, "automated-assessment", { kind: "assessment", passed: false, score: 50, items: { t1: "passed", t2: "failed" } }],
    ]);
  });

  it("leaves out per-item detail an attempt didn't keep, rather than counting it as wrong", () => {
    const [record] = assessmentEvidence(progressWith({ "recovery-stampede": { quizAttempts: [{ id: id(1), score: 100, passed: true, completedAt: at(1) }], challengeAttempts: [] } }));
    expect(record.outcome).toEqual({ kind: "assessment", passed: true, score: 100 });
  });

  it("marks attempts at an optional warm-up challenge (issue 158)", () => {
    const records = assessmentEvidence(
      progressWith({
        "duplicate-writes": { quizAttempts: [], challengeAttempts: [{ id: id(1), score: 100, passed: true, verdict: "accepted", completedAt: at(1) }] },
        "recovery-stampede": { quizAttempts: [], challengeAttempts: [{ id: id(2), score: 100, passed: true, verdict: "accepted", completedAt: at(2) }] },
      }),
    );
    expect(records.map((r) => [r.source.id, r.warmUp ?? false])).toEqual([
      ["duplicate-writes", true],
      ["recovery-stampede", false],
    ]);
  });

  it("folds older attempts without ids into one conservative record", () => {
    const records = assessmentEvidence(
      progressWith({
        "recovery-stampede": {
          quizAttempts: [
            { score: 100, passed: true, completedAt: at(3), answers: { q1: { chosen: ["a"], correct: true }, q2: { chosen: ["b"], correct: true } } },
            { score: 40, passed: false, completedAt: at(1), answers: { q1: { chosen: ["c"], correct: false } } },
            { id: id(9), score: 100, passed: true, completedAt: at(5) },
          ],
          challengeAttempts: [],
        },
      }),
    );
    expect(records).toHaveLength(2);
    const folded = records.find((r) => !r.source.attempt)!;
    expect(folded.observedAt).toBe(at(3));
    // Passed only if every one passed; an item only if it passed every time.
    expect(folded.outcome).toEqual({ kind: "assessment", passed: false, score: 40, items: { q1: "failed", q2: "passed" } });
  });
});

describe("lab adapter (P6-04-03, -04)", () => {
  it("records each run's goals, assertions and workload, versioned by model", () => {
    const [record] = labEvidence(progressWith({ "recovery-stampede": { quizAttempts: [], challengeAttempts: [], labRuns: [run(1, { assertions: { "probes-within-limit": "failed" } })] } }));
    expect(record.source).toEqual({ kind: "lab-run", id: "recovery-stampede", version: "half-open-stampede@1", attempt: id(1) });
    expect(record.verification).toBe("experiment-replay");
    expect(record.integrity).toBe("validated");
    expect(record.outcome).toMatchObject({
      kind: "experiment",
      termination: "completed",
      goals: { "ends-closed": "not-met" },
      assertions: { "probes-within-limit": "failed" },
      workload: "feedf00d",
    });
  });

  it("leaves assertions out of a run saved before 7.6: unknown, not failed", () => {
    const [record] = labEvidence(progressWith({ "recovery-stampede": { quizAttempts: [], challengeAttempts: [], labRuns: [run(1, { workload: undefined })] } }));
    expect(record.outcome).not.toHaveProperty("assertions");
    expect(record.outcome).not.toHaveProperty("workload");
  });

  it("keeps a budget-exhausted run's ending, and marks a run of a lab the lesson no longer has unavailable", () => {
    const records = labEvidence(
      progressWith({ "recovery-stampede": { quizAttempts: [], challengeAttempts: [], labRuns: [run(1, { status: "budget-exhausted" }), run(2, { labId: "old-lab" })] } }),
    );
    expect(records.map((r) => [r.outcome.kind === "experiment" && r.outcome.termination, r.integrity])).toEqual([
      ["budget-exhausted", "validated"],
      ["completed", "unavailable"],
    ]);
  });

  it("folds older runs without ids into one conservative record per lab version", () => {
    const records = labEvidence(
      progressWith({
        "recovery-stampede": {
          quizAttempts: [],
          challengeAttempts: [],
          labRuns: [run(1, { id: undefined, ...fixed }), run(2, { id: undefined, goals: { "ends-closed": "met", "no-crashes": "not-met" } })],
        },
      }),
    );
    expect(records).toHaveLength(1);
    expect(records[0].source.attempt).toBeUndefined();
    expect(records[0].outcome).toMatchObject({ goals: { "ends-closed": "met", "no-crashes": "not-met" } });
  });
});

describe("controlled comparisons (decision issue 372, item 4)", () => {
  const comparisons = (labRuns: LabRun[]) => comparisonEvidence(progressWith({ "recovery-stampede": { quizAttempts: [], challengeAttempts: [], labRuns } }));

  it("pairs a fixed run with the latest earlier run that missed a goal under the same workload", () => {
    const [record, ...rest] = comparisons([run(1), run(2, { controls: { halfOpen: "bounded", probeLimit: 2 } }), run(3, fixed)]);
    expect(rest).toEqual([]);
    expect(record.source).toEqual({ kind: "lab-comparison", id: "recovery-stampede", version: "half-open-stampede@1", attempt: `${id(2)}+${id(3)}` });
    expect(record.outcome).toEqual({
      kind: "comparison",
      labId: stampede.id,
      before: canonicalId({ kind: "lab-run", id: "recovery-stampede", version: "half-open-stampede@1", attempt: id(2) }),
      after: canonicalId({ kind: "lab-run", id: "recovery-stampede", version: "half-open-stampede@1", attempt: id(3) }),
    });
  });

  it("needs the same workload: removing the outage isn't a fix", () => {
    expect(comparisons([run(1), run(2, { ...fixed, workload: "00000000" })])).toEqual([]);
  });

  it("needs different settings, the same seed and model version, and a completed earlier run", () => {
    expect(comparisons([run(1, { controls: fixed.controls }), run(2, fixed)])).toEqual([]);
    expect(comparisons([run(1, { seed: 7 }), run(2, fixed)])).toEqual([]);
    expect(comparisons([run(1, { model: { id: stampede.model.id, version: 99 } }), run(2, fixed)])).toEqual([]);
    expect(comparisons([run(1, { status: "budget-exhausted" }), run(2, fixed)])).toEqual([]);
  });

  it("needs the order: a miss, then a fix", () => {
    expect(comparisons([run(2), run(1, fixed)])).toEqual([]);
  });

  it("can't pair runs saved before 7.6, which have no workload or id", () => {
    expect(comparisons([run(1, { workload: undefined }), run(2, { ...fixed, workload: undefined })])).toEqual([]);
    expect(comparisons([run(1, { id: undefined }), run(2, fixed)])).toEqual([]);
  });
});

describe("expedition adapter (P6-04-05)", () => {
  const stage = "stage-1-office";
  it("records each graded stage run with its content version and tests", () => {
    const [record] = expeditionEvidence(
      progressWith({}, { "land-office": { runs: [{ id: id(1), stageId: stage, version: FINGERPRINT, passed: true, verdict: "accepted", completedAt: at(1), tests: { office_files_a_claim: "passed", x: "skipped" } }] } }),
    );
    expect(record.source).toEqual({ kind: "expedition-run", id: "land-office", version: FINGERPRINT, attempt: id(1) });
    expect(record.integrity).toBe("validated");
    expect(record.outcome).toEqual({ kind: "assessment", passed: true, stage, items: { office_files_a_claim: "passed" } });
  });

  it("marks an unknown stage unavailable, and folds runs without ids per stage and version", () => {
    const records = expeditionEvidence(
      progressWith({}, {
        "land-office": {
          runs: [
            { stageId: stage, version: FINGERPRINT, passed: true, verdict: "accepted", completedAt: at(1) },
            { stageId: stage, version: FINGERPRINT, passed: false, verdict: "rejected", completedAt: at(2) },
            { id: id(3), stageId: "stage-9-gone", version: FINGERPRINT, passed: true, verdict: "accepted", completedAt: at(3) },
          ],
        },
      }),
    );
    expect(records.map((r) => [r.source.attempt, r.integrity, r.outcome.kind === "assessment" && r.outcome.passed])).toEqual([
      [id(3), "unavailable", true],
      [`stage:${stage}`, "validated", false],
    ]);
  });
});
