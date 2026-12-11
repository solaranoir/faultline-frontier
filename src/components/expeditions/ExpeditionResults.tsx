import type { Expedition } from "../../schemas/expedition";
import type { CompletedExpeditionRun } from "../../schemas/expedition-run";
import { outcomeIcon, verdictCopy } from "../challenges/result-copy";
import { Callout } from "../ui/Callout";
import { Icon } from "../ui/Icon";

type Props = {
  run: CompletedExpeditionRun;
  expedition: Expedition;
  /** Stages the learner had passed before this run, to call regressions out. */
  passedBefore: readonly string[];
};

/** A verification's results, grouped by the stage each test belongs to (ADR 0005 §3). */
export function ExpeditionResults({ run, expedition, passedBefore }: Props) {
  const copy = verdictCopy[run.verdict];
  const verified = expedition.stages.findIndex((s) => s.id === run.stageId);
  const stages = expedition.stages.slice(0, verified + 1);
  const failing = (stageId: string) =>
    run.tests.filter((t) => t.stageId === stageId && t.outcome !== "passed");
  const regressions = stages.slice(0, verified).filter((s) => failing(s.id).length > 0);
  const hasOutput = run.output.stdout.length > 0 || run.output.stderr.length > 0;

  return (
    <section
      aria-labelledby="run-results-heading"
      className={`space-y-5 rounded-panel border border-l-4 border-ff-border bg-ff-surface p-5 ${copy.tone}`}
    >
      <h2 id="run-results-heading" className="flex items-start gap-2 font-display text-section font-bold text-ff-heading">
        <Icon name={copy.icon} className={`mt-[0.2em] ${copy.iconTone}`} />
        <span>
          {run.verdict === "accepted"
            ? `Stage ${verified + 1} passed: every test of stages 1 to ${verified + 1} passed`
            : copy.title}
        </span>
      </h2>

      {regressions.length > 0 && (
        <Callout variant="important" label="Earlier work broke" as="div" role="note">
          <ul className="mt-1 list-disc pl-5 text-caption">
            {regressions.map((stage) => {
              const index = expedition.stages.indexOf(stage) + 1;
              const count = failing(stage.id).length;
              return (
                <li key={stage.id}>
                  Stage {index}, {stage.title}: {count} {count === 1 ? "test fails" : "tests fail"}
                  {passedBefore.includes(stage.id) ? " that passed before." : "."}
                </li>
              );
            })}
          </ul>
        </Callout>
      )}

      {run.message && (
        <pre
          tabIndex={0}
          className="overflow-x-auto whitespace-pre-wrap rounded-control bg-ff-code-surface p-3 font-mono text-code text-ff-code-text"
        >
          {run.message}
        </pre>
      )}

      {run.tests.length > 0 &&
        stages.map((stage, index) => {
          const tests = run.tests.filter((t) => t.stageId === stage.id);
          if (tests.length === 0) return null;
          const passed = tests.filter((t) => t.outcome === "passed").length;
          const headingId = `run-stage-${stage.id}`;
          return (
            <section key={stage.id} aria-labelledby={headingId} className="space-y-2">
              <h3 id={headingId} className="font-display text-card font-bold text-ff-heading">
                Stage {index + 1}: {stage.title}{" "}
                <span className="font-mono text-meta font-normal tabular-nums text-ff-muted">
                  ({passed} of {tests.length} passed)
                </span>
              </h3>
              <ul aria-label={`Stage ${index + 1} test results`} className="space-y-2">
                {tests.map((test) => {
                  const described = stage.tests.find((t) => t.testId === test.testId);
                  return (
                    <li key={test.testId} className="rounded-control border border-ff-border p-3">
                      <p className="flex items-center gap-2 font-semibold [overflow-wrap:anywhere]">
                        <Icon name={outcomeIcon[test.outcome].name} className={outcomeIcon[test.outcome].tone} />
                        {test.visibility === "hidden" ? "A hidden test" : (described?.name ?? test.testId)}
                        <span className="sr-only">: {test.outcome}</span>
                      </p>
                      {test.visibility === "public" && test.message && (
                        <pre
                          tabIndex={0}
                          className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-control bg-ff-code-surface p-2 font-mono text-code text-ff-code-text"
                        >
                          {test.message}
                        </pre>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

      {hasOutput && (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-caption font-semibold">
            Program output{run.output.truncated ? " (truncated)" : ""}
          </summary>
          <pre
            tabIndex={0}
            className="mt-2 max-h-64 overflow-auto rounded-control bg-ff-code-surface p-3 font-mono text-code text-ff-code-text"
          >
            {run.output.stdout}
            {run.output.stderr}
          </pre>
        </details>
      )}
    </section>
  );
}
