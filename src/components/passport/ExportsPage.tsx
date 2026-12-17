import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";

import { RESET_EXPLANATION } from "../../passport/persistence/ledger";
import { buildExport, DEFAULT_EXPORT_OPTIONS, exportJson, fieldPaths, MAX_IMPORT_BYTES, type ExportOptions } from "../../passport/portability/envelope";
import { commitImport, previewImport, readImportFile, type ImportPreview, type ParsedFile, type Rejection } from "../../passport/portability/import";
import { portfolioMarkdown } from "../../passport/portability/markdown";
import { Button, ButtonLink } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Panel } from "../ui/Panel";
import { useDocumentTitle } from "../ui/use-document-title";
import { downloadBackup, downloadText, fileDate } from "./download";
import { COMMIT_FAILURES, pageTitle } from "./labels";
import { Heading } from "./PassportParts";
import { usePassport } from "./passport-state";
import { PRINT_PATH } from "./paths";
import { buildPortfolio } from "./portfolio";

/**
 * Export, import and print (7.6, issue 119; P6-07-03 to -07, -10). Exports
 * are selective by default and previewed field by field; imports are
 * previewed and committed explicitly, all or nothing; a reset offers a
 * backup first.
 */

const sectionHeading = "font-display text-section font-bold text-ff-heading";
const FIELD = "min-h-11 w-full rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control";

export function ExportsPage() {
  useDocumentTitle(pageTitle("Export and print"));
  return (
    <div className="space-y-8">
      <Heading>Export and print</Heading>
      <ExportSection />
      <PrintSection />
      <ImportSection />
      <ResetSection />
    </div>
  );
}

/** Plain words for the file's fields, by path; the list below them is the file's own. */
const FIELD_GROUPS: { prefix: string; text: string }[] = [
  { prefix: "identity", text: "the name you typed" },
  { prefix: "reflections", text: "your reflections' text, with when you wrote them" },
  { prefix: "evidence", text: "each evidence record: its source, attempt, dates, origin and outcome" },
  { prefix: "awards", text: "each award: its definition, version, level, when it was recorded and the evidence it cites" },
];

function ExportSection() {
  const { index, ledger, evaluation } = usePassport();
  const id = useId();
  const [options, setOptions] = useState<ExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const records = useMemo(() => (index.status === "known" ? index.records : []), [index]);
  // The preview is built by the same code as the file, so it can't say something the file doesn't.
  const envelope = useMemo(() => buildExport(records, ledger, options, new Date(0).toISOString()), [records, ledger, options]);
  const paths = useMemo(() => [...fieldPaths(envelope).entries()].sort(([a], [b]) => (a < b ? -1 : 1)), [envelope]);
  const set = <K extends keyof ExportOptions>(key: K, value: ExportOptions[K]) => setOptions((current) => ({ ...current, [key]: value }));
  const included = FIELD_GROUPS.filter((group) => paths.some(([path]) => path === group.prefix || path.startsWith(`${group.prefix}.`) || path.startsWith(`${group.prefix}[`)));

  const downloadJson = () => {
    const now = new Date().toISOString();
    downloadText(`faultline-frontier-passport-${fileDate(now)}.json`, exportJson(buildExport(records, ledger, options, now)), "application/json");
  };
  const downloadMarkdown = () => {
    const now = new Date().toISOString();
    downloadText(`faultline-frontier-portfolio-${fileDate(now)}.md`, portfolioMarkdown(buildPortfolio(evaluation, ledger, records, options, now)), "text/markdown");
  };

  return (
    <Panel as="section" aria-labelledby={`${id}-heading`} className="space-y-4">
      <h2 id={`${id}-heading`} className={sectionHeading}>
        Export your passport
      </h2>
      <p className="text-body">
        A JSON file another browser's passport can import, or a Markdown portfolio to read and share. By default both leave out your name, your
        reflections and the details of each attempt.
      </p>
      <fieldset className="space-y-3">
        <legend className="font-semibold">Also include</legend>
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" checked={options.reflections} onChange={(event) => set("reflections", event.target.checked)} className="mt-1 size-5" />
          <span>
            Your reflections ({ledger.reflections.length})
          </span>
        </label>
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" checked={options.details} onChange={(event) => set("details", event.target.checked)} className="mt-1 size-5" />
          <span>Details: results by question and test, and each lab run's seed, settings, checks and workload</span>
        </label>
        <div className="space-y-1">
          <label htmlFor={`${id}-name`} className="block font-semibold">
            Name to include (optional)
          </label>
          <input id={`${id}-name`} value={options.name} maxLength={120} onChange={(event) => set("name", event.target.value)} aria-describedby={`${id}-name-note`} className={FIELD} />
          <p id={`${id}-name-note`} className="text-caption text-ff-muted">
            Used only in this file and isn't saved. Leave it empty to leave your name out.
          </p>
        </div>
      </fieldset>
      <p className="flex items-start gap-2 text-body">
        <Icon name="warning" className="mt-1 shrink-0" />
        <span>
          <strong className="font-semibold">Recorded only in this browser.</strong> Nobody else has checked these records, and a file can be edited, so an
          export shows what you did only to someone who takes your word for it.
        </span>
      </p>
      <section aria-labelledby={`${id}-preview`} className="space-y-2">
        <h3 id={`${id}-preview`} className="font-semibold">
          What the file will contain
        </h3>
        <ul className="ml-4 list-disc text-body">
          <li>
            {envelope.evidence.length} evidence records and {envelope.awards.length} awards
          </li>
          {included.map((group) => (
            <li key={group.prefix}>{group.text}</li>
          ))}
          {!options.name.trim() && <li>no name</li>}
          {!options.reflections && <li>no reflections</li>}
          {!options.details && <li>no per-question results, lab seeds or settings</li>}
        </ul>
        <details className="text-caption">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-ff-accent">Every field in the file ({paths.length})</summary>
          <ul aria-label="Fields in the file" className="mt-2 space-y-0.5 font-mono [overflow-wrap:anywhere]">
            {paths.map(([path, count]) => (
              <li key={path}>
                {path} ({count})
              </li>
            ))}
          </ul>
        </details>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button icon="copy" onClick={downloadJson}>
          Download JSON
        </Button>
        <Button variant="secondary" icon="book" onClick={downloadMarkdown}>
          Download Markdown portfolio
        </Button>
      </div>
    </Panel>
  );
}

function PrintSection() {
  const id = useId();
  return (
    <Panel as="section" aria-labelledby={`${id}-heading`} className="space-y-3">
      <h2 id={`${id}-heading`} className={sectionHeading}>
        Print
      </h2>
      <p className="text-body">
        A printable passport for Letter, A4 or A5 paper: choose the size in your browser's print dialog, or save it as a PDF there. Qualification sheets and
        confirmation cards are printed from each qualification, route seal and lab run.
      </p>
      <p>
        <ButtonLink to={PRINT_PATH} variant="secondary">
          Open the printable passport
        </ButtonLink>
      </p>
    </Panel>
  );
}

const REJECTIONS = (rejection: Rejection): string => {
  switch (rejection.reason) {
    case "too-large":
      return `That file is over ${MAX_IMPORT_BYTES / 1024 / 1024} MiB, the most the passport imports, so it wasn't read.`;
    case "not-json":
      return "That file isn't readable JSON, so it isn't a passport export.";
    case "too-deep":
      return "That file is nested more deeply than a passport export can be, so it wasn't read further.";
    case "too-many-records":
      return "That file holds more than 10,000 evidence records, the most the passport imports.";
    case "not-a-passport":
      return "That file isn't a Field Passport export. A Marshal's Log export can't be imported here.";
    case "unsupported-version":
      return "That file was written by a version of Faultline Frontier this one can't read.";
    case "malformed":
      return `That file doesn't match the passport's format (at ${rejection.at}).`;
    case "broken-reference":
      return `That file refers to records it doesn't contain (at ${rejection.at}).`;
  }
};

type ImportState =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "rejected"; message: string }
  | { kind: "previewed"; file: ParsedFile; preview: ImportPreview; name: string; note?: string }
  | { kind: "done"; message: string };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function ImportSection() {
  const { index, ledger, repository, refresh } = usePassport();
  const id = useId();
  const [state, setState] = useState<ImportState>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const known = index.status === "known" ? index : null;

  useEffect(() => {
    if (state.kind !== "idle" && state.kind !== "reading") result.current?.focus();
  }, [state.kind]);

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    if (!chosen || !known) return;
    // The size is checked before a byte is read.
    if (chosen.size > MAX_IMPORT_BYTES) {
      setState({ kind: "rejected", message: `${REJECTIONS({ reason: "too-large" })} Nothing was changed.` });
      return;
    }
    setState({ kind: "reading" });
    const read = readImportFile(new Uint8Array(await chosen.arrayBuffer()));
    if (!read.ok) {
      setState({ kind: "rejected", message: `${REJECTIONS(read.rejection)} Nothing was changed.` });
      return;
    }
    setState({ kind: "previewed", file: read.file, preview: previewImport(ledger, known, read.file), name: chosen.name });
  };

  const reset = () => {
    setState({ kind: "idle" });
    if (input.current) input.current.value = "";
  };

  const commit = () => {
    if (state.kind !== "previewed" || !known) return;
    const outcome = commitImport(repository, known, state.file, state.preview);
    refresh();
    if (outcome.ok) {
      const added = state.preview.evidence.additions.length + state.preview.awards.additions.length + state.preview.reflections.additions.length;
      setState({ kind: "done", message: `Imported ${count(added, "item", "items")} from ${state.name}.` });
      if (input.current) input.current.value = "";
    } else if (outcome.reason === "stale") {
      setState({
        ...state,
        preview: previewImport(repository.read(), known, state.file),
        note: "Your passport changed since this preview, so nothing was imported. Here is a fresh preview: check it and import again.",
      });
    } else if (outcome.reason === "nothing") setState({ kind: "done", message: "Nothing new to import, so nothing was changed." });
    else setState({ kind: "rejected", message: COMMIT_FAILURES[outcome.reason] });
  };

  return (
    <Panel as="section" aria-labelledby={`${id}-heading`} className="space-y-4">
      <h2 id={`${id}-heading`} className={sectionHeading}>
        Import a passport file
      </h2>
      <p className="text-body">
        Bring in a file exported from a Field Passport. You'll see what it would add before anything changes. Imported records are kept as history and never
        count toward an award here, and nothing imported replaces what this browser recorded.
      </p>
      <div className="space-y-1">
        <label htmlFor={`${id}-file`} className="block font-semibold">
          Passport file (JSON, up to 10 MiB)
        </label>
        <input
          ref={input}
          id={`${id}-file`}
          type="file"
          accept="application/json,.json"
          disabled={!known}
          onChange={(event) => void choose(event)}
          className="block max-w-full text-control file:mr-3 file:min-h-11 file:rounded-control file:border file:border-ff-accent file:bg-transparent file:px-4 file:font-semibold file:text-ff-accent"
        />
        {!known && <p className="text-caption text-ff-muted">Importing waits until your saved progress can be read.</p>}
      </div>
      {state.kind === "reading" && (
        <p role="status" className="text-caption">
          Reading the file…
        </p>
      )}
      <div ref={result} tabIndex={-1} className="space-y-3 outline-none">
        {state.kind === "rejected" && (
          <p role="alert" className="flex items-start gap-2 text-body">
            <Icon name="warning" className="mt-1 shrink-0" />
            <span>{state.message}</span>
          </p>
        )}
        {state.kind === "done" && (
          <p role="status" className="text-body">
            {state.message}
          </p>
        )}
        {state.kind === "previewed" && <PreviewSummary state={state} onCommit={commit} onCancel={reset} />}
      </div>
    </Panel>
  );
}

function PreviewSummary({ state, onCommit, onCancel }: { state: Extract<ImportState, { kind: "previewed" }>; onCommit: () => void; onCancel: () => void }) {
  const { preview, file, name, note } = state;
  const { evidence, awards, reflections } = preview;
  const lines = [
    [evidence.additions.length, "new evidence record to add, labelled imported", "new evidence records to add, labelled imported"],
    [evidence.duplicates.length, "evidence record already here (skipped)", "evidence records already here (skipped)"],
    [evidence.conflicts.length, "evidence record that disagrees with one here (not imported; nothing here changes)", "evidence records that disagree with ones here (not imported; nothing here changes)"],
    [evidence.deleted.length, "evidence record you deleted here (skipped)", "evidence records you deleted here (skipped)"],
    [preview.unsupported, "record from a newer version (skipped)", "records from a newer version (skipped)"],
    [awards.additions.length, "award to keep as imported history", "awards to keep as imported history"],
    [awards.duplicates.length, "award already here (skipped)", "awards already here (skipped)"],
    [awards.conflicts.length, "award that disagrees with one here (skipped)", "awards that disagree with ones here (skipped)"],
    [reflections.additions.length, "new reflection", "new reflections"],
    [reflections.duplicates.length, "reflection already here (skipped)", "reflections already here (skipped)"],
    [reflections.conflicts.length, "reflection that disagrees with one here (skipped)", "reflections that disagree with ones here (skipped)"],
  ] as const;
  return (
    <section aria-labelledby="import-preview-heading" className="space-y-3">
      <h3 id="import-preview-heading" className="font-semibold [overflow-wrap:anywhere]">
        Preview: {name}
      </h3>
      {note && (
        <p role="status" className="text-body">
          {note}
        </p>
      )}
      <ul className="ml-4 list-disc text-body">
        {lines
          .filter(([n]) => n > 0)
          .map(([n, one, many]) => (
            <li key={one}>{count(n, one, many)}</li>
          ))}
      </ul>
      {file.envelope.identity && (
        <p className="text-caption [overflow-wrap:anywhere]">
          The file names someone: “{file.envelope.identity.name}”. The name isn't kept.
        </p>
      )}
      {preview.empty ? (
        <p className="text-body">Nothing new to import.</p>
      ) : !preview.fits ? (
        <p role="alert" className="text-body">
          This would take the passport past its storage budget in this browser, so it can't be imported. Nothing was changed.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {!preview.empty && preview.fits && <Button onClick={onCommit}>Import</Button>}
        <Button variant="tertiary" onClick={onCancel}>
          {preview.empty || !preview.fits ? "Close" : "Cancel"}
        </Button>
      </div>
    </section>
  );
}

/** Resetting the passport (P6-04-13 through a page: decision issue 383, item 5). */
function ResetSection() {
  const { index, ledger, repository, refresh } = usePassport();
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);

  const close = () => {
    setConfirming(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };

  const reset = () => {
    const result = repository.reset();
    refresh();
    setMessage(result.ok ? "The passport was reset in this browser." : "The passport couldn't be reset in this browser. Nothing was changed.");
    close();
  };

  return (
    <Panel as="section" aria-labelledby={`${id}-heading`} className="space-y-3">
      <h2 id={`${id}-heading`} className={sectionHeading}>
        Reset the passport
      </h2>
      <p className="text-body">{RESET_EXPLANATION}</p>
      {message && (
        <p role="status" className="text-body">
          {message}
        </p>
      )}
      {confirming ? (
        <section aria-labelledby={`${id}-confirm`} className="space-y-3 rounded-control border border-ff-border p-4">
          <h3 id={`${id}-confirm`} ref={confirmHeading} tabIndex={-1} className="font-semibold">
            Reset the passport?
          </h3>
          <p className="text-body">This can't be undone. Download a backup first if you might want these records again: it can be imported later.</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" icon="copy" onClick={() => downloadBackup(index.status === "known" ? index.records : [], ledger)}>
              Download a backup
            </Button>
            <Button icon="reset" onClick={reset}>
              Reset
            </Button>
            <Button variant="tertiary" onClick={close}>
              Cancel
            </Button>
          </div>
        </section>
      ) : (
        <Button ref={trigger} variant="secondary" icon="reset" onClick={() => setConfirming(true)}>
          Reset the passport…
        </Button>
      )}
    </Panel>
  );
}
