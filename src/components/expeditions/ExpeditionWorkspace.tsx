import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";

import { getLearningModule, getLessonPath } from "../../content/registry";
import type { RunnerConfig } from "../../runner/config";
import { describeRunnerError } from "../../runner/runner";
import type { Expedition } from "../../schemas/expedition";
import type { CompletedExpeditionRun } from "../../schemas/expedition-run";
import { CodeEditor } from "../challenges/CodeEditor";
import { Button } from "../ui/Button";
import { Callout } from "../ui/Callout";
import { Chip, ChipList } from "../ui/Chip";
import { Icon, type IconName } from "../ui/Icon";
import { TextLink } from "../ui/lists";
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
  /** Called once for each run that finishes grading; the page records it in progress (issue 180). */
  onGraded?: (run: CompletedExpeditionRun) => void;
  /** Stages passed in progress for this content version, which may come from another device by sync. */
  recordedPasses?: readonly string[];
};

const STATUS_TEXT: Record<StageStatus, string> = {
  "not-started": "Not started",
  "in-progress": "In progress",
  passed: "Passed",
};

/** Decorative: the status is also given as text. */
const STATUS_ICON: Record<StageStatus, { name: IconName; tone: string }> = {
  "not-started": { name: "minus", tone: "text-ff-muted" },
  "in-progress": { name: "clock", tone: "text-ff-accent" },
  passed: { name: "check", tone: "text-ff-success" },
};

const sectionHeading = "font-display text-section font-bold text-ff-heading";
const subHeading = "font-display text-card font-bold text-ff-heading";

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
        <p className="font-mono text-meta font-medium uppercase text-ff-accent">Frontier Expedition</p>
        <h1 className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]">
          {expedition.title}
        </h1>
        <p className="max-w-reading text-body text-ff-muted">{expedition.summary}</p>
        <ChipList label="Expedition limits">
          {[
            <Chip key="stages" icon="trail">{expedition.stages.length} stages</Chip>,
            <Chip key="time" icon="clock">{expedition.timeLimitSeconds}s per verification</Chip>,
            <Chip key="memory">{expedition.memoryLimitMb} MB memory</Chip>,
          ]}
        </ChipList>
      </header>

      {updated && (
        <Callout variant="tip" label="Updated" as="div" className="text-caption">
          <p role="status">
            This expedition has been updated since you last worked on it. Your code was kept; stage progress starts
            afresh.
          </p>
        </Callout>
      )}

      {runnerConfig.mode === "fake" && (
        <Callout variant="warning" label="Simulated grader" as="div" role="note" className="text-caption">
          <p>
            Your code is not executed; results are generated for development. Add{" "}
            <code># fake-verdict: timeout</code> (or any verdict) to a file to preview other outcomes.
          </p>
        </Callout>
      )}

      <section aria-labelledby="briefing-heading" className="space-y-3">
        <h2 id="briefing-heading" className={sectionHeading}>
          Briefing
        </h2>
        {expedition.briefing.map((paragraph) => (
          <p key={paragraph} className="max-w-reading text-body [overflow-wrap:anywhere]">
            {paragraph}
          </p>
        ))}
        {expedition.recommendedLessons.length > 0 && (
          <div className="space-y-1">
            <h3 className="font-semibold">Lessons that help (optional)</h3>
            <ul className="flex flex-wrap gap-x-6">
              {expedition.recommendedLessons.map((slug) => (
                <li key={slug}>
                  <TextLink to={getLessonPath(slug)} className="inline-flex min-h-11 items-center">
                    {getLearningModule(slug)?.lesson.title ?? slug}
                  </TextLink>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <nav aria-labelledby="stages-heading" className="space-y-3">
        <h2 id="stages-heading" className={sectionHeading}>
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
                  className={`flex min-h-11 w-full flex-col items-start rounded-panel border p-4 text-left hover:shadow-[inset_0_0_0_2px_currentColor] ${
                    current ? "border-ff-accent bg-ff-selected" : "border-ff-border bg-ff-surface"
                  }`}
                >
                  <span className="flex w-full flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold [overflow-wrap:anywhere]">
                      Stage {index + 1}: {s.title}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-meta text-ff-muted">
                      <Icon name={STATUS_ICON[sStatus].name} className={STATUS_ICON[sStatus].tone} />
                      {STATUS_TEXT[sStatus]}
                    </span>
                  </span>
                  <span className="mt-1 text-caption text-ff-muted">{s.goal}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section aria-labelledby="stage-heading" className="space-y-6">
        <div className="space-y-3">
          <h2 id="stage-heading" className={`${sectionHeading} [overflow-wrap:anywhere]`}>
            Stage {stageIndex + 1}: {stage.title}
            <span className="sr-only">, {STATUS_TEXT[status]}</span>
          </h2>
          <p className="max-w-reading font-semibold">{stage.goal}</p>
          {stage.instructions.map((paragraph) => (
            <p key={paragraph} className="max-w-reading text-body [overflow-wrap:anywhere]">
              {paragraph}
            </p>
          ))}
        </div>

        <section aria-labelledby="verifies-heading" className="space-y-2">
          <h3 id="verifies-heading" className={subHeading}>
            What this stage verifies
          </h3>
          <ul className="space-y-2">
            {publicTests.map((test) => (
              <li key={test.testId} className="rounded-control border border-ff-border bg-ff-surface p-3 text-caption">
                <span className="font-semibold">{test.name}</span>
                <p className="mt-1 text-ff-muted">{test.description}</p>
              </li>
            ))}
          </ul>
          <p className="text-caption text-ff-muted">
            {hiddenCount > 0 && `Plus ${hiddenCount} hidden ${hiddenCount === 1 ? "test" : "tests"}, which report pass or fail only. `}
            {stageIndex > 0 && `Verifying this stage also runs every test of stages 1 to ${stageIndex}.`}
          </p>
        </section>

        <section aria-labelledby="hints-heading" className="space-y-2">
          <h3 id="hints-heading" className={subHeading}>
            Hints
          </h3>
          {hintsShown > 0 && (
            <ol className="max-w-reading list-decimal space-y-2 pl-6 [overflow-wrap:anywhere]" aria-live="polite">
              {stage.hints.slice(0, hintsShown).map((hint) => (
                <li key={hint} className="pl-1">
                  {hint}
                </li>
              ))}
            </ol>
          )}
          {hintsShown < stage.hints.length ? (
            <Button
              variant="secondary"
              icon="info"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  hintsShown: { ...current.hintsShown, [stage.id]: hintsShown + 1 },
                }))
              }
            >
              {hintsShown === 0 ? "Show a hint" : "Show the next hint"} ({hintsShown + 1} of {stage.hints.length})
            </Button>
          ) : (
            <p className="text-caption text-ff-muted">That's every hint for this stage.</p>
          )}
        </section>

        <section aria-labelledby="workspace-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="workspace-heading" className={subHeading}>
              Your workspace
            </h3>
            <p className="text-caption text-ff-muted">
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
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3 font-mono text-caption hover:shadow-[inset_0_0_0_2px_currentColor] ${
                    isActive ? "border-ff-accent bg-ff-selected" : "border-ff-border bg-ff-surface"
                  }`}
                >
                  {!file.editable && <Icon name="lock" className="text-ff-muted" />}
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
                <p className="flex items-start gap-2 text-caption text-ff-muted">
                  <Icon name="lock" className="mt-1" />
                  <span>
                    Read-only: supplied by the expedition. Your code can use it but can't change it.
                  </span>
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
            <Button disabled={!canRun} onClick={verify}>
              {busy ? "Running tests…" : `Verify stage ${stageIndex + 1}`}
            </Button>
            <Button variant="secondary" icon="reset" onClick={resetThisStage}>
              Reset this stage
            </Button>
          </div>

          {!runnerConfig.expeditions && (
            <p className="text-caption text-ff-muted">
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
            <p
              role="alert"
              className="flex items-start gap-2 rounded-control border border-l-4 border-ff-border border-l-ff-danger bg-ff-surface p-4"
            >
              <Icon name="warning" className="mt-1 text-ff-danger" />
              <span>{describeRunnerError(state.error)}</span>
            </p>
          )}
          {state.phase === "completed" && (
            <ExpeditionResults run={state.run} expedition={expedition} passedBefore={passedBefore} />
          )}
        </div>

        <section aria-labelledby="walkthrough-heading" className="space-y-2">
          <h3 id="walkthrough-heading" className={subHeading}>
            Reference walkthrough
          </h3>
          {status === "passed" ? (
            <details>
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
                How the reference solves stage {stageIndex + 1}
              </summary>
              {stage.walkthrough.map((paragraph) => (
                <p key={paragraph} className="mt-2 max-w-reading text-body [overflow-wrap:anywhere]">
                  {paragraph}
                </p>
              ))}
            </details>
          ) : (
            <p className="text-caption text-ff-muted">The walkthrough opens once this stage passes.</p>
          )}
        </section>
      </section>
    </section>
  );
}
