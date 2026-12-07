import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";

import { getLearningModule, getLessonPath } from "../../content/registry";
import type { RunnerConfig } from "../../runner/config";
import { describeRunnerError } from "../../runner/runner";
import type { Expedition } from "../../schemas/expedition";
import type { CompletedExpeditionRun } from "../../schemas/expedition-run";
import { CodeEditor } from "../challenges/CodeEditor";
import {
  enterStage,
  loadExpeditionDraft,
  resetStage,
  runFiles,
  saveExpeditionDraft,
  stageChanged,
  stageStatus,
  workspaceAt,
  type ExpeditionDraft,
  type StageStatus,
} from "./expedition-drafts";
import { ExpeditionResults } from "./ExpeditionResults";
import { useExpeditionRun } from "./useExpeditionRun";

type Props = {
  expedition: Expedition;
  runnerConfig: RunnerConfig;
  /** Called once for each run that finishes grading; the page records it in progress (#180). */
  onGraded?: (run: CompletedExpeditionRun) => void;
  /** Stages passed in progress for this content version, which may come from another device by sync. */
  recordedPasses?: readonly string[];
};

const STATUS_TEXT: Record<StageStatus, string> = {
  "not-started": "Not started",
  "in-progress": "In progress",
  passed: "Passed",
};

const STATUS_MARK: Record<StageStatus, string> = {
  "not-started": "○",
  "in-progress": "◐",
  passed: "✓",
};

export function ExpeditionWorkspace({ expedition, runnerConfig, onGraded, recordedPasses = [] }: Props) {
  const [{ draft: initial, updated }] = useState(() => loadExpeditionDraft(expedition));
  const [ownDraft, setDraft] = useState<ExpeditionDraft>(() => enterStage(expedition, initial, initial.stageId));
  // A stage passed in progress counts as passed here too.
  const missing = recordedPasses.filter((id) => !ownDraft.passed.includes(id));
  const draft = missing.length ? { ...ownDraft, passed: [...ownDraft.passed, ...missing] } : ownDraft;
  const [passedBefore, setPassedBefore] = useState<readonly string[]>([]);

  // Record each completed run: the stage was attempted, and passed if accepted.
  const recordRun = useCallback(
    (run: CompletedExpeditionRun) => {
      if (run.verdict === "internal_error") return; // the platform failed, not the learner
      setDraft((current) => ({
        ...current,
        attempted: current.attempted.includes(run.stageId) ? current.attempted : [...current.attempted, run.stageId],
        passed:
          run.verdict === "accepted" && !current.passed.includes(run.stageId)
            ? [...current.passed, run.stageId]
            : current.passed,
      }));
      onGraded?.(run);
    },
    [onGraded]
  );
  const { state, start, reset } = useExpeditionRun(runnerConfig.expeditions, recordRun);

  const stageIndex = expedition.stages.findIndex((s) => s.id === draft.stageId);
  const stage = expedition.stages[stageIndex];
  const files = workspaceAt(expedition, draft, stage.id);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const defaultPath =
    files.find((f) => f.editable && f.stageId === stage.id)?.path ?? files.find((f) => f.editable)?.path ?? files[0]?.path;
  const activePath = files.some((f) => f.path === selected[stage.id]) ? selected[stage.id] : defaultPath;
  const active = files.find((f) => f.path === activePath);

  useEffect(() => {
    saveExpeditionDraft(expedition, ownDraft);
  }, [expedition, ownDraft]);

  const busy = state.phase === "submitting" || state.phase === "pending";
  const canRun = Boolean(runnerConfig.expeditions) && !busy;
  const status = stageStatus(draft, stage.id);
  const hintsShown = draft.hintsShown[stage.id] ?? 0;
  const publicTests = stage.tests.filter((t) => t.visibility === "public");
  const hiddenCount = stage.tests.length - publicTests.length;

  const openStage = (stageId: string) => {
    reset();
    setDraft((current) => enterStage(expedition, current, stageId));
  };

  const editFile = (path: string, content: string) =>
    setDraft((current) => ({ ...current, files: { ...current.files, [path]: content } }));

  const verify = () => {
    setPassedBefore(draft.passed);
    void start({ expeditionId: expedition.id, stageId: stage.id, files: runFiles(expedition, draft, stage.id) });
  };

  const resetThisStage = () => {
    if (
      stageChanged(expedition, draft, stage.id) &&
      !window.confirm(`Restore the files to how they were when you opened stage ${stageIndex + 1}? Your changes since then are lost.`)
    ) {
      return;
    }
    reset();
    setDraft((current) => resetStage(expedition, current, stage.id));
  };

  const fileTabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = files.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (index + 1) % files.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (index - 1 + files.length) % files.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setSelected((current) => ({ ...current, [stage.id]: files[next].path }));
    fileTabs.current[next]?.focus();
  };

  return (
    <section aria-label="Frontier Expedition" className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-frontier-amber">Frontier Expedition</p>
        <h1 className="text-3xl font-bold">{expedition.title}</h1>
        <p className="text-lg text-frontier-text/85">{expedition.summary}</p>
        <ul className="flex flex-wrap gap-2 text-sm" aria-label="Expedition limits">
          <li className="rounded-full bg-frontier-panel px-3 py-1">{expedition.stages.length} stages</li>
          <li className="rounded-full bg-frontier-panel px-3 py-1">{expedition.timeLimitSeconds}s per verification</li>
          <li className="rounded-full bg-frontier-panel px-3 py-1">{expedition.memoryLimitMb} MB memory</li>
        </ul>
      </header>

      {updated && (
        <p role="status" className="rounded-lg border border-frontier-teal/60 bg-frontier-panel p-3 text-sm">
          This expedition has been updated since you last worked on it. Your code was kept; stage progress starts afresh.
        </p>
      )}

      {runnerConfig.mode === "fake" && (
        <p role="note" className="rounded-lg border border-frontier-amber/60 bg-frontier-panel p-3 text-sm">
          <strong>Simulated grader.</strong> Your code is not executed; results are generated for development. Add{" "}
          <code># fake-verdict: timeout</code> (or any verdict) to a file to preview other outcomes.
        </p>
      )}

      <section aria-labelledby="briefing-heading" className="space-y-3">
        <h2 id="briefing-heading" className="text-xl font-semibold">
          Briefing
        </h2>
        {expedition.briefing.map((paragraph) => (
          <p key={paragraph} className="leading-7 text-frontier-text/90">
            {paragraph}
          </p>
        ))}
        {expedition.recommendedLessons.length > 0 && (
          <div className="space-y-1">
            <h3 className="font-semibold">Lessons that help (optional)</h3>
            <ul className="flex flex-wrap gap-x-6">
              {expedition.recommendedLessons.map((slug) => (
                <li key={slug}>
                  <Link
                    to={getLessonPath(slug)}
                    className="inline-flex min-h-11 items-center text-frontier-teal underline hover:text-frontier-amber"
                  >
                    {getLearningModule(slug)?.lesson.title ?? slug}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <nav aria-labelledby="stages-heading" className="space-y-3">
        <h2 id="stages-heading" className="text-xl font-semibold">
          Stages
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {expedition.stages.map((s, index) => {
            const sStatus = stageStatus(draft, s.id);
            const current = s.id === stage.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={current ? "step" : undefined}
                  onClick={() => openStage(s.id)}
                  className={`flex min-h-11 w-full flex-col items-start rounded-xl border p-4 text-left ${
                    current ? "border-frontier-amber bg-frontier-panel" : "border-white/10 hover:border-frontier-teal"
                  }`}
                >
                  <span className="flex w-full items-baseline justify-between gap-2">
                    <span className="font-semibold">
                      Stage {index + 1}: {s.title}
                    </span>
                    <span className="shrink-0 text-sm text-frontier-text/80">
                      <span aria-hidden="true">{STATUS_MARK[sStatus]} </span>
                      {STATUS_TEXT[sStatus]}
                    </span>
                  </span>
                  <span className="mt-1 text-sm text-frontier-text/80">{s.goal}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section aria-labelledby="stage-heading" className="space-y-6">
        <div className="space-y-3">
          <h2 id="stage-heading" className="text-2xl font-bold">
            Stage {stageIndex + 1}: {stage.title}
            <span className="sr-only">, {STATUS_TEXT[status]}</span>
          </h2>
          <p className="font-semibold text-frontier-text/90">{stage.goal}</p>
          {stage.instructions.map((paragraph) => (
            <p key={paragraph} className="leading-7 text-frontier-text/90">
              {paragraph}
            </p>
          ))}
        </div>

        <section aria-labelledby="verifies-heading" className="space-y-2">
          <h3 id="verifies-heading" className="text-lg font-semibold">
            What this stage verifies
          </h3>
          <ul className="space-y-2">
            {publicTests.map((test) => (
              <li key={test.testId} className="rounded-lg bg-frontier-panel p-3 text-sm">
                <span className="font-semibold">{test.name}</span>
                <p className="mt-1 text-frontier-text/80">{test.description}</p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-frontier-text/80">
            {hiddenCount > 0 && `Plus ${hiddenCount} hidden ${hiddenCount === 1 ? "test" : "tests"}, which report pass or fail only. `}
            {stageIndex > 0 && `Verifying this stage also runs every test of stages 1 to ${stageIndex}.`}
          </p>
        </section>

        <section aria-labelledby="hints-heading" className="space-y-2">
          <h3 id="hints-heading" className="text-lg font-semibold">
            Hints
          </h3>
          {hintsShown > 0 && (
            <ol className="list-decimal space-y-2 pl-6" aria-live="polite">
              {stage.hints.slice(0, hintsShown).map((hint) => (
                <li key={hint} className="leading-7">
                  {hint}
                </li>
              ))}
            </ol>
          )}
          {hintsShown < stage.hints.length ? (
            <button
              type="button"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  hintsShown: { ...current.hintsShown, [stage.id]: hintsShown + 1 },
                }))
              }
              className="min-h-11 rounded-lg border border-frontier-teal px-4 py-2"
            >
              {hintsShown === 0 ? "Show a hint" : "Show the next hint"} ({hintsShown + 1} of {stage.hints.length})
            </button>
          ) : (
            <p className="text-sm text-frontier-text/80">That's every hint for this stage.</p>
          )}
        </section>

        <section aria-labelledby="workspace-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="workspace-heading" className="text-lg font-semibold">
              Your workspace
            </h3>
            <p className="text-xs text-frontier-text/80">
              Saved in this browser as you type. In the editor, Tab indents; press Ctrl+M (Ctrl+Shift+M on Mac) to make
              Tab move focus instead.
            </p>
          </div>

          <div role="tablist" aria-label="Files" className="flex flex-wrap gap-2">
            {files.map((file, index) => {
              const isActive = file.path === activePath;
              return (
                <button
                  key={file.path}
                  ref={(element) => {
                    fileTabs.current[index] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`file-tab-${index}`}
                  aria-selected={isActive}
                  aria-label={file.editable ? undefined : `${file.path} (read-only)`}
                  aria-controls="file-panel"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setSelected((current) => ({ ...current, [stage.id]: file.path }))}
                  onKeyDown={(event) => onTabKey(event, index)}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 font-mono text-sm ${
                    isActive ? "border-frontier-amber bg-frontier-panel" : "border-white/15"
                  }`}
                >
                  {!file.editable && <span aria-hidden="true">🔒</span>}
                  {file.path}
                </button>
              );
            })}
          </div>

          {active && (
            <div
              role="tabpanel"
              id="file-panel"
              aria-labelledby={`file-tab-${files.indexOf(active)}`}
              className="space-y-2"
            >
              {!active.editable && (
                <p className="text-sm text-frontier-text/80">
                  <span aria-hidden="true">🔒 </span>Read-only: supplied by the expedition. Your code can use it but
                  can't change it.
                </p>
              )}
              <CodeEditor
                key={active.path}
                value={active.content}
                onChange={(next) => active.editable && editFile(active.path, next)}
                readOnly={!active.editable}
                label={`${active.path}${active.editable ? "" : ", read-only"}`}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canRun}
              onClick={verify}
              className="min-h-11 rounded-lg bg-amber-500 px-5 py-2 font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Running tests…" : `Verify stage ${stageIndex + 1}`}
            </button>
            <button type="button" onClick={resetThisStage} className="min-h-11 rounded-lg border border-slate-500 px-4 py-2">
              Reset this stage
            </button>
          </div>

          {!runnerConfig.expeditions && (
            <p className="text-sm text-frontier-text/80">
              The grader isn't connected yet. You can write and save your code now; verification opens when the
              grader is available.
            </p>
          )}
        </section>

        <div aria-live="polite">
          {state.phase === "submitting" && <p role="status">Sending your workspace…</p>}
          {state.phase === "pending" && (
            <p role="status">{state.run.status === "queued" ? "Queued for verification…" : "Running tests…"}</p>
          )}
          {state.phase === "failed" && (
            <p role="alert" className="rounded-lg border-l-4 border-red-400 bg-frontier-panel p-4">
              {describeRunnerError(state.error)}
            </p>
          )}
          {state.phase === "completed" && (
            <ExpeditionResults run={state.run} expedition={expedition} passedBefore={passedBefore} />
          )}
        </div>

        <section aria-labelledby="walkthrough-heading" className="space-y-2">
          <h3 id="walkthrough-heading" className="text-lg font-semibold">
            Reference walkthrough
          </h3>
          {status === "passed" ? (
            <details>
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
                How the reference solves stage {stageIndex + 1}
              </summary>
              {stage.walkthrough.map((paragraph) => (
                <p key={paragraph} className="mt-2 leading-7 text-frontier-text/90">
                  {paragraph}
                </p>
              ))}
            </details>
          ) : (
            <p className="text-sm text-frontier-text/80">The walkthrough opens once this stage passes.</p>
          )}
        </section>
      </section>
    </section>
  );
}
