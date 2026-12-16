import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { LEVEL_LABELS } from "../../passport/definitions";
import type { EvidenceRecord, Origin, SourceKind } from "../../passport/evidence";
import { addReflection, deleteEvidence, MAX_REFLECTION_CHARS, reflectionEvidenceId, type Award } from "../../passport/persistence/ledger";
import { trusted } from "../../passport/rules/evaluate";
import { Button, ButtonLink } from "../ui/Button";
import { TextLink } from "../ui/lists";
import { Panel } from "../ui/Panel";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { downloadBackup } from "./download";
import {
  evidenceTitle,
  INTEGRITY_LABELS,
  matchesSearch,
  ORIGIN_LABELS,
  outcomeSummary,
  SOURCE_KIND_LABELS,
  VERIFICATION_LABELS,
} from "./evidence-labels";
import { COMMIT_FAILURES, competencyTitle, IMPORTED_AWARD_LABEL, pageTitle } from "./labels";
import { Heading, ListWithInspector, PassportNotFound } from "./PassportParts";
import { usePassport } from "./passport-state";
import { ARCHIVE_PATH, cardPath, evidencePath } from "./paths";
import { definitionTitle } from "./selectors";

/**
 * The evidence archive (7.6, issue 119; P6-07-01, -02): every record the
 * passport holds, searchable, with where each came from, and an inspector
 * for one record with its reflections. Deleting a record offers a backup
 * first (decision issue 383, item 5).
 */

const FIELD = "min-h-11 w-full rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const when = (record: EvidenceRecord) => record.observedAt ?? record.recordedAt;


const KIND_FILTERS: { value: "all" | SourceKind; label: string }[] = [
  { value: "all", label: "All kinds" },
  ...(Object.entries(SOURCE_KIND_LABELS) as [SourceKind, string][]).map(([value, label]) => ({ value, label })),
];

const ORIGIN_FILTERS: { value: "all" | Origin; label: string }[] = [
  { value: "all", label: "Any origin" },
  { value: "native", label: ORIGIN_LABELS.native },
  { value: "imported", label: "Imported" },
  { value: "reflection", label: "Your reflections" },
];

const awardTitle = (award: Award) =>
  award.kind === "competency" ? `${competencyTitle(award.definitionId)}: ${LEVEL_LABELS[award.level!]}` : definitionTitle(award.definitionId);

export function ArchivePage() {
  const { id } = useParams();
  const { index } = usePassport();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const query = params.get("q") ?? "";
  const kind = params.get("kind") ?? "all";
  const origin = params.get("origin") ?? "all";
  const records = index.status === "known" ? index.records : [];
  const selected = id === undefined ? undefined : records.find((record) => record.id === id);
  const missing = id !== undefined && index.status === "known" && !selected;
  useDocumentTitle(missing ? NOT_FOUND_TITLE : pageTitle(selected ? evidenceTitle(selected) : "Evidence archive"));
  if (missing) return <PassportNotFound />;

  const setParam = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const shown = [...records]
    .reverse()
    .filter((record) => (kind === "all" || record.source.kind === kind) && (origin === "all" || record.origin === origin) && matchesSearch(record, query));
  const search = params.toString() ? `?${params.toString()}` : "";

  const list = (
    <div className="space-y-4">
      <form role="search" aria-label="Evidence" className="grid gap-3 sm:grid-cols-3" onSubmit={(event) => event.preventDefault()}>
        <div className="space-y-1 sm:col-span-3">
          <label htmlFor="archive-search" className="block font-semibold">
            Search the archive
          </label>
          <input id="archive-search" type="search" value={query} onChange={(event) => setParam("q", event.target.value, "")} className={FIELD} />
        </div>
        <div className="space-y-1">
          <label htmlFor="archive-kind" className="block font-semibold">
            Kind
          </label>
          <select id="archive-kind" value={kind} onChange={(event) => setParam("kind", event.target.value, "all")} className={FIELD}>
            {KIND_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="archive-origin" className="block font-semibold">
            Origin
          </label>
          <select id="archive-origin" value={origin} onChange={(event) => setParam("origin", event.target.value, "all")} className={FIELD}>
            {ORIGIN_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>
      </form>
      <p role="status" className="text-caption text-ff-muted">
        {shown.length === records.length ? `${records.length} records` : `${shown.length} of ${records.length} records`}
      </p>
      {shown.length === 0 ? (
        <p className="text-body">{records.length === 0 ? "Nothing recorded yet. Lessons, quizzes, challenges and lab runs you save will appear here." : "No records match."}</p>
      ) : (
        <ul className="space-y-1">
          {shown.map((record) => (
            <li key={record.id}>
              <Link
                to={`${evidencePath(record.id)}${search}`}
                aria-current={record.id === selected?.id ? "page" : undefined}
                className="block min-h-11 rounded-control px-2 py-1 hover:bg-ff-selected aria-[current=page]:bg-ff-selected"
              >
                <span className={`block font-semibold underline underline-offset-4 [overflow-wrap:anywhere] ${record.id === selected?.id ? "text-ff-text" : "text-ff-accent"}`}>
                  {evidenceTitle(record)}
                </span>
                <span className="block text-caption text-ff-text">
                  {SOURCE_KIND_LABELS[record.source.kind]} · {outcomeSummary(record)} · {dateFormat.format(new Date(when(record)))}
                </span>
                {record.origin !== "native" && <span className="block text-caption text-ff-text">{ORIGIN_LABELS[record.origin]}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {index.status === "known" && index.quarantined.length > 0 && (
        <section aria-labelledby="conflicts-heading" className="space-y-2">
          <h2 id="conflicts-heading" className="font-display text-card font-bold">
            In conflict
          </h2>
          <p className="text-caption">
            These records disagree with another record of the same attempt, so none of their versions counts. Nothing was chosen between them.
          </p>
          <ul className="ml-4 list-disc text-caption [overflow-wrap:anywhere]">
            {index.quarantined.map((each) => (
              <li key={each.id}>{each.id}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Heading>Evidence archive</Heading>
      <p className="text-body">
        Everything your saved work shows, with where each record came from. Imported records and reflections are kept here, but only work recorded in this
        browser counts toward an award.
      </p>
      {notice && (
        <p role="status" className="rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
          {notice}
        </p>
      )}
      {index.status !== "known" ? (
        <p className="text-body">Nothing is listed until your saved progress can be read.</p>
      ) : (
        <ListWithInspector backTo={`${ARCHIVE_PATH}${search}`} backLabel="All evidence" list={list} inspector={selected && <EvidenceInspector key={selected.id} record={selected} />} />
      )}
    </div>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <dt className="font-semibold">{term}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const ITEM_WORDS = { passed: "passed", failed: "not passed" } as const;
const GOAL_WORDS = { met: "met", "not-met": "not met", "no-data": "no data", "not-evaluated": "not evaluated" } as const;
const ASSERTION_WORDS = { passed: "held", failed: "didn't hold", inconclusive: "inconclusive", "not-evaluated": "not evaluated" } as const;

/** What a record shows, in full. Every piece of text from the record is rendered as text. */
function OutcomeDetails({ record }: { record: EvidenceRecord }) {
  const { index } = usePassport();
  const outcome = record.outcome;
  const pairs = (entries: [string, string][]) => (
    <ul className="ml-4 list-disc">
      {entries.map(([key, value]) => (
        <li key={key}>
          {key}: {value}
        </li>
      ))}
    </ul>
  );
  switch (outcome.kind) {
    case "completion":
      return <p>Completed.</p>;
    case "assessment":
      return (
        <div className="space-y-2">
          <p>{outcomeSummary(record)}.</p>
          {outcome.items && Object.keys(outcome.items).length > 0 && pairs(Object.entries(outcome.items).map(([key, value]) => [key, ITEM_WORDS[value]]))}
        </div>
      );
    case "experiment":
      return (
        <div className="space-y-2">
          <p>{outcomeSummary(record)}.</p>
          {Object.keys(outcome.goals).length > 0 && (
            <>
              <h4 className="font-semibold">Goals</h4>
              {pairs(Object.entries(outcome.goals).map(([key, value]) => [key, GOAL_WORDS[value]]))}
            </>
          )}
          {outcome.assertions && Object.keys(outcome.assertions).length > 0 && (
            <>
              <h4 className="font-semibold">Checks</h4>
              {pairs(Object.entries(outcome.assertions).map(([key, value]) => [key, ASSERTION_WORDS[value]]))}
            </>
          )}
          <dl className="space-y-1">
            {outcome.seed !== undefined && <Detail term="Seed">{outcome.seed}</Detail>}
            {outcome.workload && <Detail term="Workload">{outcome.workload}</Detail>}
            {outcome.controls && (
              <Detail term="Settings">
                {Object.entries(outcome.controls)
                  .map(([key, value]) => `${key} ${value}`)
                  .join(", ") || "defaults"}
              </Detail>
            )}
          </dl>
        </div>
      );
    case "comparison": {
      const known = index.status === "known" ? new Set(index.records.map((each) => each.id)) : new Set<string>();
      const run = (id: string, label: string) => (known.has(id) ? <TextLink to={evidencePath(id)}>{label}</TextLink> : `${label} (no longer listed)`);
      return (
        <p>
          A run that missed a goal, then one with changed settings that met them all: {run(outcome.before, "the run before")} and {run(outcome.after, "the run after")}.
        </p>
      );
    }
    case "reflection":
      return <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{outcome.text}</p>;
  }
}

/** Why a record does or doesn't count, in words. */
function countsText(record: EvidenceRecord): string {
  if (trusted(record)) return "It can count toward awards whose requirements it matches.";
  if (record.origin === "imported") return "It was imported, so it's kept as history and never counts toward an award here.";
  if (record.origin === "reflection") return "It's self-reported, so it never counts toward an award.";
  if (record.warmUp) return "It's an optional warm-up, which never counts toward an award.";
  return `It doesn't count toward an award: ${INTEGRITY_LABELS[record.integrity].toLowerCase()}.`;
}

/** P6-07-02: one record, its provenance and what cites it. */
function EvidenceInspector({ record }: { record: EvidenceRecord }) {
  const { ledger } = usePassport();
  const heading = useRef<HTMLHeadingElement>(null);
  const citing = [...ledger.awards, ...ledger.importedAwards].filter((award) => award.evidenceIds.includes(record.id));
  const reflections = ledger.reflections.filter((reflection) => reflection.about === record.id);

  useEffect(() => heading.current?.focus(), [record.id]);

  return (
    <Panel as="section" aria-labelledby="evidence-title" className="space-y-4">
      <div className="space-y-1">
        <h2 id="evidence-title" ref={heading} tabIndex={-1} className="font-display text-card font-bold [overflow-wrap:anywhere]">
          {evidenceTitle(record)}
        </h2>
        <p className="text-caption text-ff-muted">
          {SOURCE_KIND_LABELS[record.source.kind]} · {dateFormat.format(new Date(when(record)))}
        </p>
      </div>
      <section aria-labelledby="provenance-heading" className="space-y-2">
        <h3 id="provenance-heading" className="font-semibold">
          Where it came from
        </h3>
        <dl className="space-y-1 text-caption">
          <Detail term="Origin">{ORIGIN_LABELS[record.origin]}</Detail>
          <Detail term="How it was shown">{VERIFICATION_LABELS[record.verification]}</Detail>
          <Detail term="Standing">{INTEGRITY_LABELS[record.integrity]}</Detail>
          {record.source.version && <Detail term="Content version">{record.source.version}</Detail>}
          {record.source.attempt && <Detail term="Attempt">{record.source.attempt}</Detail>}
          {record.observedAt && <Detail term="Happened">{new Date(record.observedAt).toLocaleString()}</Detail>}
          <Detail term="Recorded">{new Date(record.recordedAt).toLocaleString()}</Detail>
          <Detail term="Record id">
            <code className="font-mono">{record.id}</code>
          </Detail>
        </dl>
        <p className="text-caption">{countsText(record)}</p>
      </section>
      <section aria-labelledby="shows-heading" className="space-y-2 text-body">
        <h3 id="shows-heading" className="font-semibold">
          What it shows
        </h3>
        <OutcomeDetails record={record} />
      </section>
      <section aria-labelledby="cited-heading" className="space-y-2">
        <h3 id="cited-heading" className="font-semibold">
          Cited by
        </h3>
        {citing.length === 0 ? (
          <p className="text-caption">No recorded award cites it.</p>
        ) : (
          <ul className="ml-4 list-disc text-caption">
            {citing.map((award) => (
              <li key={`${award.origin}:${award.id}`}>
                {awardTitle(award)}, version {award.version}
                {award.origin === "imported" ? ` (${IMPORTED_AWARD_LABEL})` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>
      {record.source.kind !== "reflection" && <Reflections record={record} reflections={reflections} />}
      {record.source.kind === "lab-run" && (
        <p>
          <ButtonLink to={cardPath("experiment", record.id)} variant="secondary">
            Print an experiment card
          </ButtonLink>
        </p>
      )}
      <DeleteEvidence record={record} cited={citing.length} />
    </Panel>
  );
}

function Reflections({ record, reflections }: { record: EvidenceRecord; reflections: { id: string; text: string; createdAt: string }[] }) {
  const { ledger, repository, refresh } = usePassport();
  const id = useId();
  const [text, setText] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length === 0) {
      setMessage("Write something first: an empty reflection isn't saved.");
      return;
    }
    const result = repository.commit(ledger.revision, (current) =>
      addReflection(current, { id: crypto.randomUUID(), text, about: record.id, createdAt: new Date().toISOString() }),
    );
    refresh();
    if (result.ok) {
      setText("");
      setMessage("Reflection saved.");
    } else setMessage(COMMIT_FAILURES[result.reason]);
  };

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-2">
      <h3 id={`${id}-heading`} className="font-semibold">
        Your reflections on it
      </h3>
      {reflections.length > 0 && (
        <ul className="space-y-2">
          {reflections.map((reflection) => (
            <li key={reflection.id} className="rounded-control border border-ff-border p-3">
              <p className="whitespace-pre-wrap text-body [overflow-wrap:anywhere]">{reflection.text}</p>
              <p className="mt-1 text-caption text-ff-muted">
                Written {dateFormat.format(new Date(reflection.createdAt))} · <TextLink to={evidencePath(reflectionEvidenceId(reflection.id))}>Open as a record</TextLink>
              </p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={save} className="space-y-2">
        <label htmlFor={`${id}-text`} className="block text-caption font-semibold">
          Add a reflection
        </label>
        <textarea
          id={`${id}-text`}
          value={text}
          maxLength={MAX_REFLECTION_CHARS}
          rows={3}
          onChange={(event) => setText(event.target.value)}
          aria-describedby={`${id}-note`}
          className="w-full rounded-control border border-ff-border bg-ff-elevated p-2 text-control"
        />
        <p id={`${id}-note`} className="text-caption text-ff-muted">
          For you: what you noticed or would do differently. Reflections are self-reported, stay in this browser, and leave exports unless you include them.
        </p>
        <Button type="submit" variant="secondary">
          Save reflection
        </Button>
        {message && (
          <p role="status" className="text-caption">
            {message}
          </p>
        )}
      </form>
    </section>
  );
}

/** Deleting a record (P6-04-12 through a page: decision issue 383, item 5), with a backup offered first. */
function DeleteEvidence({ record, cited }: { record: EvidenceRecord; cited: number }) {
  const { ledger, index, repository, refresh } = usePassport();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);

  const what =
    record.origin === "imported"
      ? "The imported record is removed from this browser."
      : record.origin === "reflection"
        ? "The reflection's text is removed."
        : "It's hidden from the passport. Your lesson progress isn't changed, so resetting the passport later would bring it back.";
  const awards = cited > 0 ? ` ${cited === 1 ? "The award that cites it is" : `The ${cited} awards that cite it are`} kept and marked affected.` : "";

  const remove = () => {
    const result = repository.commit(ledger.revision, (current) => deleteEvidence(current, record.id, new Date().toISOString()));
    refresh();
    if (result.ok) navigate(ARCHIVE_PATH, { state: { notice: `Deleted: ${evidenceTitle(record)}, ${SOURCE_KIND_LABELS[record.source.kind].toLowerCase()}.` } });
    else setMessage(COMMIT_FAILURES[result.reason]);
  };

  if (!confirming) {
    return (
      <p>
        <Button ref={trigger} variant="tertiary" icon="cross" onClick={() => setConfirming(true)}>
          Delete this evidence…
        </Button>
      </p>
    );
  }
  return (
    <section aria-labelledby="delete-heading" className="space-y-3 rounded-control border border-ff-border p-4">
      <h3 id="delete-heading" ref={confirmHeading} tabIndex={-1} className="font-semibold">
        Delete this evidence?
      </h3>
      <p className="text-body">
        {what}
        {awards} You can download a backup of the whole passport first.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" icon="copy" onClick={() => downloadBackup(index.status === "known" ? index.records : [], ledger)}>
          Download a backup
        </Button>
        <Button onClick={remove}>Delete</Button>
        <Button
          variant="tertiary"
          onClick={() => {
            setConfirming(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        >
          Cancel
        </Button>
      </div>
      {message && (
        <p role="status" className="text-caption">
          {message}
        </p>
      )}
    </section>
  );
}
