import { useId, useState } from "react";

import type { ControlSpec, MetricSpec } from "../../engine/model";
import { compareRecords } from "../../engine/records/compare";
import type { AssertionOutcome } from "../../engine/records/execute";
import { exportRecord, importRecord, type LabRecord } from "../../engine/records/record";
import { LAB_LIMITS } from "../../engine/scheduler";
import type { Lab } from "../../schemas/lab";
import { BUTTON, formatValue, SECTION_HEADING } from "./lab-format";

const OUTCOME_TEXT: Record<AssertionOutcome, string> = {
  "not-evaluated": "Not evaluated",
  failed: "Failed",
  passed: "Passed (this run only)",
  inconclusive: "Inconclusive",
};

const KIND_TEXT = { safety: "Safety", liveness: "Liveness", performance: "Performance" } as const;

/** The lab's experimental assertions, re-executed from the record (P4-07-01 to -03). */
export function AssertionResults({ lab, record }: { lab: Lab; record: LabRecord }) {
  if (lab.assertions.length === 0) return null;
  return (
    <div className="space-y-2 text-sm">
      <h3 className="font-semibold">Assertions</h3>
      <p className="text-caption text-ff-muted">
        Experimental checks on the events this run produced. A pass covers only this run, not every run. None of them changes the lesson's completion.
      </p>
      <ul className="space-y-2">
        {lab.assertions.map((assertion) => {
          const result = record.results.assertions.find((r) => r.id === assertion.id);
          return (
            <li key={assertion.id} className="rounded-control border border-ff-border p-3">
              <p className="flex flex-wrap justify-between gap-2">
                <span>
                  <span className="text-ff-muted">{KIND_TEXT[assertion.kind]}:</span> {assertion.description}
                </span>
                <span className="font-semibold">{result ? OUTCOME_TEXT[result.outcome] : OUTCOME_TEXT["not-evaluated"]}</span>
              </p>
              {result && (
                <>
                  <p className="text-caption">{result.detail}</p>
                  {result.evidence.length > 0 && <p className="font-mono text-caption">Evidence: {result.evidence.join(", ")}</p>}
                  {result.assumptions.length > 0 && <p className="text-caption text-ff-muted">Assumes: {result.assumptions.join("; ")}.</p>}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function download(lab: Lab, record: LabRecord) {
  const blob = new Blob([exportRecord(record)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${lab.id}-seed-${record.inputs.seed}-${record.results.traceHash}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

const signed = (value: number, unit: string) => `${value > 0 ? "+" : ""}${formatValue(value, unit)}`;

/**
 * Records and comparison (ticket 105): download this run's record, keep it
 * (or an imported one) as the baseline, and compare. At most two records are
 * kept, the baseline and this run (LAB_LIMITS.maxComparisonRecords), for the
 * session only.
 */
export function RecordsPanel({
  lab,
  current,
  metricSpecs,
  controlSpecs,
  hiddenFaultTypes = [],
}: {
  lab: Lab;
  /** This run's record, once it has finished. */
  current: LabRecord | null;
  metricSpecs: MetricSpec[];
  controlSpecs: ControlSpec[];
  /** Concealed fault types not yet revealed: left out of the comparison's fault lists (ticket 90). */
  hiddenFaultTypes?: string[];
}) {
  const id = useId();
  const shownFault = (key: string) => !hiddenFaultTypes.some((type) => key.startsWith(`${type} on `));
  const [baseline, setBaseline] = useState<{ record: LabRecord; source: string } | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string; details?: string[] } | null>(null);

  const importFile = async (file: File) => {
    // Size first: a file over the limit is never read (P4-07-08).
    if (file.size > LAB_LIMITS.maxImportBytes) {
      setMessage({ kind: "error", text: `The file is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is ${LAB_LIMITS.maxImportBytes / 1024 / 1024} MB.` });
      return;
    }
    const result = importRecord(await file.text(), lab);
    if (!result.ok) {
      setMessage({ kind: "error", text: result.error });
      return;
    }
    setBaseline({ record: result.record, source: `imported from ${file.name}` });
    setMessage(
      result.mismatches.length === 0
        ? { kind: "info", text: "Imported and re-executed: the results match the file. It's now the baseline." }
        : {
            kind: "info",
            text: "Imported and re-executed. The file's own results didn't match, so they were ignored; the re-executed results are shown. It's now the baseline.",
            details: result.mismatches,
          },
    );
  };

  const comparison = baseline && current ? compareRecords(baseline.record, current, metricSpecs, controlSpecs) : null;

  return (
    <section id="lab-records" aria-labelledby="records-heading" className="scroll-mt-24 space-y-4">
      <h2 id="records-heading" className={SECTION_HEADING}>
        Records and comparison
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!current} onClick={() => current && download(lab, current)} className={BUTTON.secondary}>
          Download this run's record
        </button>
        <button
          type="button"
          disabled={!current}
          onClick={() => {
            if (!current) return;
            setBaseline({ record: current, source: "kept from this page" });
            setMessage({ kind: "info", text: "This run is now the baseline. Change something, run again, and compare." });
          }}
          className={BUTTON.secondary}
        >
          Keep as baseline
        </button>
      </div>
      {!current && <p className="text-caption text-ff-muted">A record is ready when the run ends.</p>}
      <div className="space-y-1">
        <label htmlFor={`${id}-import`} className="block text-sm font-semibold">
          Import a record as the baseline
        </label>
        <input
          id={`${id}-import`}
          type="file"
          accept="application/json,.json"
          aria-describedby={`${id}-import-note`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = "";
          }}
          className="block min-h-11 w-full text-sm"
        />
        <p id={`${id}-import-note`} className="text-caption text-ff-muted">
          A JSON record from this lab, up to {LAB_LIMITS.maxImportBytes / 1024 / 1024} MB. It's re-executed here: its own results and verdicts are never trusted.
        </p>
      </div>
      {message && (
        <div role={message.kind === "error" ? "alert" : undefined} className={`rounded-control border-l-4 bg-ff-surface p-3 text-caption ${message.kind === "error" ? "border-ff-danger" : "border-ff-accent"}`}>
          <p>{message.text}</p>
          {message.details && (
            <ul className="mt-1 list-disc pl-5">
              {message.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {baseline && (
        <p className="text-caption">
          Baseline: seed {baseline.record.inputs.seed}, {baseline.record.results.processedEvents} events, trace {baseline.record.results.traceHash} ({baseline.source}).
        </p>
      )}

      {comparison && (
        <div className="space-y-3">
          <h3 className="font-semibold">Baseline compared with this run</h3>
          {comparison.warnings.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-caption">
              {comparison.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          {comparison.comparable && (
            <>
              <p className="text-sm">
                {comparison.controls.length === 0
                  ? "Same starting settings."
                  : `Changed: ${comparison.controls.map((c) => `${c.label} from ${c.baseline} to ${c.current}`).join("; ")}.`}{" "}
                {comparison.faults.added.filter(shownFault).length > 0 && `Faults added: ${comparison.faults.added.filter(shownFault).join("; ")}. `}
                {comparison.faults.removed.filter(shownFault).length > 0 && `Faults removed: ${comparison.faults.removed.filter(shownFault).join("; ")}. `}
                Mid-run changes: {comparison.commands.baseline} in the baseline, {comparison.commands.current} in this run.
              </p>
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Final readings compared">
                <table className="w-full text-sm">
                  <caption className="sr-only">Final readings: baseline, this run, and the change</caption>
                  <thead>
                    <tr className="border-b border-ff-border text-left">
                      <th scope="col" className="p-1.5">Reading</th>
                      <th scope="col" className="p-1.5 text-right">Baseline</th>
                      <th scope="col" className="p-1.5 text-right">This run</th>
                      <th scope="col" className="p-1.5 text-right">Change</th>
                      <th scope="col" className="p-1.5 text-right">Relative</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    {comparison.metrics.map((metric) => (
                      <tr key={metric.id} className="border-b border-ff-border">
                        <th scope="row" className="p-1.5 text-left font-sans font-normal">
                          {metric.label}
                        </th>
                        <td className="p-1.5 text-right">{formatValue(metric.baseline, metric.unit)}</td>
                        <td className="p-1.5 text-right">{formatValue(metric.current, metric.unit)}</td>
                        <td className="p-1.5 text-right">{metric.change === null ? "unavailable" : metric.change === 0 ? "none" : signed(metric.change, metric.unit === "%" ? "points" : metric.unit)}</td>
                        <td className="p-1.5 text-right">{metric.relative === null ? "unavailable" : `${metric.relative > 0 ? "+" : ""}${Math.round(metric.relative * 1000) / 10}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-caption text-ff-muted">
                "Unavailable" means one side has no data, or the baseline is 0 so a relative change isn't defined. A difference shows what changed between these two runs, not why.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
