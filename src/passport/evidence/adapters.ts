import { labsByLesson } from "../../content/labs";
import { expeditionTests } from "../../content/expeditions/concepts";
import { learningModules } from "../../content/registry";
import type { GoalOutcome } from "../../engine/goals";
import type { TestOutcome } from "../../schemas/code-runner";
import type { ChallengeAttempt, LabRun, Progress, QuizAttempt } from "../../progress/progress-schema";
import { stableJson } from "../../sync/records";
import { canonicalId } from "./identity";
import type { EvidenceRecord, Integrity, ItemOutcome, Outcome, SourceRef, Verification } from "./types";

/**
 * The passport's read-only source adapters (P6-04-01 to -05). Each reads
 * saved progress and reports what it records, normalized; none writes
 * anything. Only these adapters assign `native` origin and `validated`
 * integrity, and only to sources that still exist in the current content.
 *
 * Missing data is unknown, never failed: an attempt without per-item detail
 * has no `items`, and a run saved before 7.6 has no `assertions`.
 */

const module = (slug: string) => (Object.hasOwn(learningModules, slug) ? learningModules[slug] : undefined);

function native(
  source: SourceRef,
  verification: Verification,
  integrity: Integrity,
  at: string,
  outcome: Outcome,
  warmUp = false,
): EvidenceRecord {
  return {
    id: canonicalId(source),
    schemaVersion: 1,
    source,
    origin: "native",
    verification,
    integrity,
    observedAt: at,
    recordedAt: at,
    outcome,
    ...(warmUp ? { warmUp: true as const } : {}),
  };
}

const latest = (times: string[]) => [...times].sort().at(-1)!;

/**
 * Older attempts without an id can't be told apart, so each source gets one
 * conservative record for all of them (EVIDENCE-PROVENANCE): it passes only
 * if every one passed, an item passes only if it passed every time it was
 * recorded, and it is dated by the latest.
 */
function conservativeItems(all: (Record<string, ItemOutcome> | undefined)[]): Record<string, ItemOutcome> | undefined {
  const detailed = all.filter((items): items is Record<string, ItemOutcome> => items !== undefined);
  if (detailed.length === 0) return undefined;
  const items: Record<string, ItemOutcome> = {};
  for (const each of detailed) {
    for (const [id, outcome] of Object.entries(each)) items[id] = items[id] === "failed" ? "failed" : outcome;
  }
  return items;
}

/** P6-04-01: lesson and simulation completion. Participation, not competence (#246). */
export function completionEvidence(progress: Progress): EvidenceRecord[] {
  const records: EvidenceRecord[] = [];
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    const current = module(slug);
    if (lesson.lessonCompletedAt) {
      records.push(
        native({ kind: "lesson", id: slug }, "recorded-completion", current ? "validated" : "unavailable", lesson.lessonCompletedAt, {
          kind: "completion",
        }),
      );
    }
    if (lesson.simulationCompletedAt) {
      records.push(
        native(
          { kind: "simulation", id: slug },
          "recorded-completion",
          current?.simulation ? "validated" : "unavailable",
          lesson.simulationCompletedAt,
          { kind: "completion" },
        ),
      );
    }
  }
  return records;
}

const quizItems = (attempt: QuizAttempt): Record<string, ItemOutcome> | undefined =>
  attempt.answers
    ? Object.fromEntries(Object.entries(attempt.answers).map(([id, answer]) => [id, answer.correct ? "passed" : "failed"]))
    : undefined;

/** A skipped test says nothing about the learner's work; an error counts as a failure. */
const testItems = (tests: Record<string, TestOutcome> | undefined): Record<string, ItemOutcome> | undefined =>
  tests
    ? Object.fromEntries(
        Object.entries(tests)
          .filter(([, outcome]) => outcome !== "skipped")
          .map(([id, outcome]) => [id, outcome === "passed" ? "passed" : "failed"]),
      )
    : undefined;

type Scored = { id?: string; passed: boolean; score: number; completedAt: string; items: Record<string, ItemOutcome> | undefined };

function assessments(kind: "quiz" | "challenge", slug: string, attempts: Scored[], integrity: Integrity, warmUp: boolean): EvidenceRecord[] {
  const records = attempts
    .filter((attempt) => attempt.id)
    .map((attempt) =>
      native({ kind, id: slug, attempt: attempt.id }, "automated-assessment", integrity, attempt.completedAt, {
        kind: "assessment",
        passed: attempt.passed,
        score: attempt.score,
        ...(attempt.items ? { items: attempt.items } : {}),
      }, warmUp),
    );
  const anonymous = attempts.filter((attempt) => !attempt.id);
  if (anonymous.length > 0) {
    const items = conservativeItems(anonymous.map((attempt) => attempt.items));
    records.push(
      native({ kind, id: slug }, "automated-assessment", integrity, latest(anonymous.map((a) => a.completedAt)), {
        kind: "assessment",
        passed: anonymous.every((attempt) => attempt.passed),
        score: Math.min(...anonymous.map((attempt) => attempt.score)),
        ...(items ? { items } : {}),
      }, warmUp),
    );
  }
  return records;
}

/** P6-04-02: quiz answers and runner-graded challenge tests (#246: executed, not self-reported). */
export function assessmentEvidence(progress: Progress): EvidenceRecord[] {
  const records: EvidenceRecord[] = [];
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    const current = module(slug);
    const quiz = lesson.quizAttempts.map((attempt) => ({ ...attempt, items: quizItems(attempt) }));
    records.push(...assessments("quiz", slug, quiz, current?.quiz ? "validated" : "unavailable", false));
    const challenge = (lesson.challengeAttempts ?? []).map((attempt: ChallengeAttempt) => ({ ...attempt, items: testItems(attempt.tests) }));
    records.push(
      ...assessments("challenge", slug, challenge, current?.challenge ? "validated" : "unavailable", Boolean(current?.challenge?.optional)),
    );
  }
  return records;
}

const labVersion = (run: Pick<LabRun, "model">) => `${run.model.id}@${run.model.version}`;

/** A goal is met only if every run met it; otherwise not met if any run missed it. */
function conservativeGoals(runs: LabRun[]): Record<string, GoalOutcome> {
  const goals: Record<string, GoalOutcome> = {};
  for (const run of runs) {
    for (const [id, outcome] of Object.entries(run.goals)) {
      const before = goals[id];
      goals[id] = before === undefined || before === outcome ? outcome : before === "not-met" || outcome === "not-met" ? "not-met" : "not-evaluated";
    }
  }
  return goals;
}

/**
 * P6-04-03 and -04: lab runs. One record per saved run, with its goals
 * (the scripted lab) and, since 7.6, its assertion outcomes and workload
 * (the experiment). A run of a lab the lesson no longer has is unavailable.
 */
export function labEvidence(progress: Progress): EvidenceRecord[] {
  const records: EvidenceRecord[] = [];
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    const lab = Object.hasOwn(labsByLesson, slug) ? labsByLesson[slug] : undefined;
    const integrity = (run: LabRun): Integrity => (lab && lab.id === run.labId ? "validated" : "unavailable");
    const runs = lesson.labRuns ?? [];
    for (const run of runs.filter((each) => each.id)) {
      records.push(
        native({ kind: "lab-run", id: slug, version: labVersion(run), attempt: run.id }, "experiment-replay", integrity(run), run.completedAt, {
          kind: "experiment",
          labId: run.labId,
          termination: run.status,
          seed: run.seed,
          controls: run.controls,
          goals: run.goals,
          ...(run.assertions ? { assertions: run.assertions } : {}),
          ...(run.workload ? { workload: run.workload } : {}),
        }),
      );
    }
    // Older runs without an id: one conservative record per lab and model version.
    const anonymous = new Map<string, LabRun[]>();
    for (const run of runs.filter((each) => !each.id)) {
      const key = `${run.labId}\u0000${labVersion(run)}`;
      anonymous.set(key, [...(anonymous.get(key) ?? []), run]);
    }
    for (const group of anonymous.values()) {
      const last = [...group].sort((a, b) => (a.completedAt < b.completedAt ? -1 : 1)).at(-1)!;
      records.push(
        native({ kind: "lab-run", id: slug, version: labVersion(last) }, "experiment-replay", integrity(last), last.completedAt, {
          kind: "experiment",
          labId: last.labId,
          termination: group.find((run) => run.status !== "completed")?.status ?? "completed",
          seed: last.seed,
          controls: last.controls,
          goals: conservativeGoals(group),
        }),
      );
    }
  }
  return records;
}

const allGoalsMet = (run: LabRun) => {
  const outcomes = Object.values(run.goals);
  return run.status === "completed" && outcomes.length > 0 && outcomes.every((outcome) => outcome === "met");
};
const missedAGoal = (run: LabRun) => run.status === "completed" && Object.values(run.goals).includes("not-met");

/**
 * Controlled comparisons, derived from run history (decision issue 372,
 * item 4): a completed run that met every goal, paired with the latest
 * earlier completed run of the same lab, model version, seed and workload,
 * with different settings, that missed a goal. Runs without an id or a
 * workload (saved before 7.6) can't be paired.
 */
export function comparisonEvidence(progress: Progress): EvidenceRecord[] {
  const records: EvidenceRecord[] = [];
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    const lab = Object.hasOwn(labsByLesson, slug) ? labsByLesson[slug] : undefined;
    const runs = (lesson.labRuns ?? [])
      .filter((run) => run.id && run.workload)
      .sort((a, b) => (a.completedAt < b.completedAt ? -1 : a.completedAt > b.completedAt ? 1 : 0));
    runs.forEach((after, index) => {
      if (!allGoalsMet(after)) return;
      const before = runs
        .slice(0, index)
        .filter(
          (run) =>
            run.completedAt < after.completedAt &&
            run.labId === after.labId &&
            labVersion(run) === labVersion(after) &&
            run.seed === after.seed &&
            run.workload === after.workload &&
            stableJson(run.controls) !== stableJson(after.controls) &&
            missedAGoal(run),
        )
        .at(-1);
      if (!before) return;
      const version = labVersion(after);
      const id = (run: LabRun) => canonicalId({ kind: "lab-run", id: slug, version, attempt: run.id });
      records.push(
        native(
          { kind: "lab-comparison", id: slug, version, attempt: `${before.id}+${after.id}` },
          "experiment-replay",
          lab && lab.id === after.labId ? "validated" : "unavailable",
          after.completedAt,
          { kind: "comparison", labId: after.labId, before: id(before), after: id(after) },
        ),
      );
    });
  }
  return records;
}

/** P6-04-05: graded expedition stage runs, by the content version they were graded against. */
export function expeditionEvidence(progress: Progress): EvidenceRecord[] {
  const records: EvidenceRecord[] = [];
  for (const [slug, expedition] of Object.entries(progress.expeditions ?? {})) {
    const tests = Object.hasOwn(expeditionTests, slug) ? expeditionTests[slug] : undefined;
    const stages = new Set(Object.values(tests ?? {}).map((test) => test.stageId));
    const anonymous: typeof expedition.runs = [];
    for (const run of expedition.runs) {
      if (!run.id) {
        anonymous.push(run);
        continue;
      }
      const items = testItems(run.tests);
      records.push(
        native(
          { kind: "expedition-run", id: slug, version: run.version, attempt: run.id },
          "automated-assessment",
          stages.has(run.stageId) ? "validated" : "unavailable",
          run.completedAt,
          { kind: "assessment", passed: run.passed, stage: run.stageId, ...(items ? { items } : {}) },
        ),
      );
    }
    // Older runs without an id: one conservative record per stage and version.
    const groups = new Map<string, typeof anonymous>();
    for (const run of anonymous) {
      const key = `${run.stageId}\u0000${run.version}`;
      groups.set(key, [...(groups.get(key) ?? []), run]);
    }
    for (const group of groups.values()) {
      const [{ stageId, version }] = group;
      const items = conservativeItems(group.map((run) => testItems(run.tests)));
      records.push(
        native(
          { kind: "expedition-run", id: slug, version, attempt: `stage:${stageId}` },
          "automated-assessment",
          stages.has(stageId) ? "validated" : "unavailable",
          latest(group.map((run) => run.completedAt)),
          { kind: "assessment", passed: group.every((run) => run.passed), stage: stageId, ...(items ? { items } : {}) },
        ),
      );
    }
  }
  return records;
}
