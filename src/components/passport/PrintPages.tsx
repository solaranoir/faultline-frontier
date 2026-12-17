import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { useParams } from "react-router-dom";

import { routes } from "../../content/atlas/routes";
import type { EvidenceRecord } from "../../passport/evidence";
import type { Award } from "../../passport/persistence/ledger";
import type { QualificationEvaluation } from "../../passport/rules";
import { Button } from "../ui/Button";
import { TextLink } from "../ui/lists";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { CARD_LABEL_ZONE, COVER_LABEL_ZONE, qualificationArtId } from "./art";
import { evidenceTitle, outcomeSummary, SOURCE_KIND_LABELS } from "./evidence-labels";
import { DRAFT_LABEL, levelLabel, pageTitle, PRINT_DISCLAIMER, STATUS_LABELS } from "./labels";
import { LabelledArt, PassportArt, PassportNotFound, RequirementTree } from "./PassportParts";
import { usePassport } from "./passport-state";
import { EXPORTS_PATH, type CardKind } from "./paths";
import { current, levelCounts, type Known } from "./selectors";

/**
 * Printing (7.6, issue 119; P6-07-07 to -09), through the browser's print
 * dialog, which also saves a PDF. Every value is rendered as a text node:
 * nothing from a record is ever HTML. Each print states the definition
 * version, its status and an evidence summary, and that it is an internal
 * learning record. There is no public verification endpoint.
 */

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

/** Recorded (historical) if an award exists, otherwise the current status, with a draft's label. */
function statusText(
  definition: { id: string; status: string },
  evaluations: Record<string, QualificationEvaluation> | undefined,
  awards: Award[],
  { draftLabel = true } = {},
): string {
  const recorded = awards.find((award) => award.definitionId === definition.id);
  if (recorded) {
    const on = dateFormat.format(new Date(recorded.recordedAt));
    return recorded.origin === "imported" ? `Imported award, recorded ${on}: not verified here` : `Awarded ${on}`;
  }
  const status = evaluations?.[definition.id]?.evaluation.status;
  const text = status ? STATUS_LABELS[status] : "Status unknown";
  return definition.status === "published" || !draftLabel ? text : `${text} · ${DRAFT_LABEL}`;
}

const evidenceText = (count: number) => (count === 0 ? "No evidence cited yet" : `${count} evidence ${count === 1 ? "record" : "records"} cited`);

/** The screen-only controls above a print: a print button and the way back. */
function PrintControls({ hint, children }: { hint: string; children?: ReactNode }) {
  return (
    <div className="space-y-3 rounded-panel border border-ff-border bg-ff-surface p-4 print:hidden">
      <p className="text-body">{hint}</p>
      {children}
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => window.print()}>
          Print
        </Button>
        <TextLink to={EXPORTS_PATH} className="inline-flex min-h-11 items-center">Back to export and print</TextLink>
      </div>
    </div>
  );
}

/** A name typed for this print only: never stored. */
function useName() {
  const id = useId();
  const [name, setName] = useState("");
  const field = (
    <div className="space-y-1">
      <label htmlFor={`${id}-name`} className="block font-semibold">
        Name to print (optional)
      </label>
      <input
        id={`${id}-name`}
        value={name}
        maxLength={120}
        onChange={(event) => setName(event.target.value)}
        className="min-h-11 w-full max-w-md rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control"
      />
      <p className="text-caption text-ff-muted">Printed on this page only, and not saved.</p>
    </div>
  );
  return { name: name.trim(), field };
}

const sheetSection = "space-y-3 break-inside-avoid";
const sheetHeading = "font-display text-card font-bold text-ff-heading";

/** P6-07-07: the passport on Letter, A4 or A5 paper. */
export function PrintPassportPage() {
  useDocumentTitle(pageTitle("Printable passport"));
  const { evaluation, ledger } = usePassport();
  const { name, field } = useName();
  const known = evaluation.status === "known" ? evaluation : undefined;
  const awards = [...ledger.awards, ...ledger.importedAwards];
  return (
    <div className="space-y-6">
      <PrintControls hint="Choose Letter, A4 or A5 paper in the print dialog. Saving as a PDF there works too.">{field}</PrintControls>
      <article aria-labelledby="print-title" className="space-y-6 text-ff-text print:text-[11pt]">
        <header className="flex flex-wrap items-start gap-4 break-inside-avoid">
          <LabelledArt id="passport-cover" zone={COVER_LABEL_ZONE} className="w-[1.75in] shrink-0" zoneClassName="flex items-center justify-center text-center">
            {/* The cover's own title, as the art expects; the heading beside it is what's read out. */}
            <span aria-hidden="true" className="font-display text-[8cqw] font-bold leading-none text-ff-art-paper">
              Field Passport
            </span>
          </LabelledArt>
          <div className="min-w-0 space-y-1">
            <h1 id="print-title" className="font-display text-lesson-title font-bold text-ff-heading print:text-[20pt]">
              Field Passport
            </h1>
            <p>Faultline Frontier · Noir Forge</p>
            {name && <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>}
            <p className="text-caption text-ff-muted">Printed {dateFormat.format(new Date())}</p>
          </div>
        </header>
        {!known && <p>Your saved progress couldn't be read, so no status is shown.</p>}
        <section aria-labelledby="print-stamps" className={sheetSection}>
          <h2 id="print-stamps" className={sheetHeading}>
            Territory survey
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3">
            {current.stamps.map((stamp) => (
              <li key={stamp.id} className="flex min-w-0 items-start gap-2 break-inside-avoid">
                <PassportArt id={stamp.id} size={48} />
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">{stamp.title}</p>
                  <p className="text-caption">
                    Version {stamp.version} · {statusText(stamp, known?.stamps, awards)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="print-qualifications" className={sheetSection}>
          <h2 id="print-qualifications" className={sheetHeading}>
            Qualification record
          </h2>
          <ul className="space-y-2">
            {current.qualifications.map((qualification) => (
              <li key={qualification.id} className="break-inside-avoid">
                <p className="font-semibold [overflow-wrap:anywhere]">{qualification.title}</p>
                <p className="text-caption">
                  {qualification.id} · definition version {qualification.version} · {evidenceText(known?.qualifications[qualification.id]?.evaluation.evidenceIds.length ?? 0)} ·{" "}
                  {statusText(qualification, known?.qualifications, awards)}
                </p>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="print-seals" className={sheetSection}>
          <h2 id="print-seals" className={sheetHeading}>
            Expedition record
          </h2>
          <ul className="space-y-2">
            {current.seals.map((seal) => (
              <li key={seal.id} className="break-inside-avoid">
                <p className="font-semibold [overflow-wrap:anywhere]">{seal.title}</p>
                <p className="text-caption">
                  Route {routes.find((route) => route.id === seal.route)?.title ?? seal.route} · definition version {seal.version} ·{" "}
                  {evidenceText(known?.seals[seal.id]?.evaluation.evidenceIds.length ?? 0)} · {statusText(seal, known?.seals, awards)}
                </p>
              </li>
            ))}
          </ul>
        </section>
        {known && <CompetencySummary evaluation={known} />}
        <p className="break-inside-avoid border-t border-ff-border pt-3 text-caption">{PRINT_DISCLAIMER}</p>
      </article>
    </div>
  );
}

function CompetencySummary({ evaluation }: { evaluation: Known }) {
  return (
    <section aria-labelledby="print-competencies" className={sheetSection}>
      <h2 id="print-competencies" className={sheetHeading}>
        Competency ledger
      </h2>
      <p>
        {levelCounts(evaluation)
          .map(({ level, count }) => `${levelLabel(level)}: ${count}`)
          .join(" · ")}
      </p>
    </section>
  );
}

/** P6-07-08: one qualification on a page: what it asks for, what was shown, and its status. */
export function PrintQualificationPage() {
  const { id } = useParams();
  const { evaluation, ledger, index } = usePassport();
  const definition = current.qualifications.find((each) => each.id === id);
  useDocumentTitle(definition ? pageTitle(`${definition.title}: printable`) : NOT_FOUND_TITLE);
  const { name, field } = useName();
  if (!definition) return <PassportNotFound />;
  const known = evaluation.status === "known" ? evaluation : undefined;
  const result = known?.qualifications[definition.id];
  const cited = new Set(result?.evaluation.evidenceIds ?? []);
  const records = index.status === "known" ? index.records.filter((record) => cited.has(record.id)) : [];
  return (
    <div className="space-y-6">
      <PrintControls hint="Choose Letter, A4 or A5 paper in the print dialog.">{field}</PrintControls>
      <article aria-labelledby="print-title" className="space-y-5 text-ff-text print:text-[11pt]">
        <header className="flex flex-wrap items-start gap-4 break-inside-avoid">
          <PassportArt id={qualificationArtId(definition.id)} size={80} />
          <div className="min-w-0 space-y-1">
            <p className="text-caption">Faultline Frontier · Field Passport · qualification</p>
            <h1 id="print-title" className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere] print:text-[20pt]">
              {definition.title}
            </h1>
            {name && <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>}
            <p>
              {definition.id} · definition version {definition.version}
            </p>
            <p className="font-semibold">Status: {statusText(definition, known?.qualifications, [...ledger.awards, ...ledger.importedAwards])}</p>
          </div>
        </header>
        {result && (
          <section aria-labelledby="print-requires" className="space-y-2">
            <h2 id="print-requires" className={sheetHeading}>
              What it asks for
            </h2>
            <RequirementTree rule={definition.requirement} evaluation={result.evaluation} />
          </section>
        )}
        <section aria-labelledby="print-evidence" className={sheetSection}>
          <h2 id="print-evidence" className={sheetHeading}>
            Evidence summary
          </h2>
          {records.length === 0 ? (
            <p>{evidenceText(0)}.</p>
          ) : (
            <ul className="ml-4 list-disc">
              {records.map((record) => (
                <li key={record.id} className="[overflow-wrap:anywhere]">
                  {evidenceTitle(record)}: {SOURCE_KIND_LABELS[record.source.kind].toLowerCase()}, {outcomeSummary(record).toLowerCase()}
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="break-inside-avoid border-t border-ff-border pt-3 text-caption">
          Printed {dateFormat.format(new Date())}. {PRINT_DISCLAIMER}
        </p>
      </article>
    </div>
  );
}

type Card = { art: string; kind: string; title: string; identifier: string; version: string; outcome: string; draft: boolean };

function cardFor(kind: string, id: string, passport: ReturnType<typeof usePassport>): Card | undefined {
  const { evaluation, ledger, index } = passport;
  const known = evaluation.status === "known" ? evaluation : undefined;
  const awards = [...ledger.awards, ...ledger.importedAwards];
  switch (kind as CardKind) {
    case "qualification": {
      const definition = current.qualifications.find((each) => each.id === id);
      if (!definition) return undefined;
      const result = known?.qualifications[id];
      return {
        art: "card-qualification",
        kind: "Qualification confirmation",
        title: definition.title,
        identifier: definition.id,
        version: `Definition version ${definition.version}`,
        outcome: `${statusText(definition, known?.qualifications, awards, { draftLabel: false })}. ${evidenceText(result?.evaluation.evidenceIds.length ?? 0)}.`,
        draft: definition.status !== "published",
      };
    }
    case "expedition": {
      const definition = current.seals.find((each) => each.id === id);
      if (!definition) return undefined;
      const result = known?.seals[id];
      return {
        art: "card-expedition",
        kind: "Expedition confirmation",
        title: definition.title,
        identifier: definition.id,
        version: `Definition version ${definition.version}`,
        outcome: `${statusText(definition, known?.seals, awards, { draftLabel: false })}. ${evidenceText(result?.evaluation.evidenceIds.length ?? 0)}.`,
        draft: definition.status !== "published",
      };
    }
    case "experiment": {
      const record: EvidenceRecord | undefined = index.status === "known" ? index.records.find((each) => each.id === id) : undefined;
      if (!record || record.outcome.kind !== "experiment") return undefined;
      return {
        art: "card-experiment",
        kind: "Experiment confirmation",
        title: `${evidenceTitle(record)}: lab run`,
        identifier: `Run ${record.source.attempt ?? "unnamed"}`,
        version: record.source.version ? `Model ${record.source.version}` : `Lab ${record.outcome.labId}`,
        outcome: `${outcomeSummary(record)}.${record.origin === "imported" ? " Imported: not verified here." : ""}`,
        draft: false,
      };
    }
    default:
      return undefined;
  }
}

const cardZone = {
  "--zone-x": `${(CARD_LABEL_ZONE.x / CARD_LABEL_ZONE.canvas[0]) * 100}%`,
  "--zone-y": `${(CARD_LABEL_ZONE.y / CARD_LABEL_ZONE.canvas[1]) * 100}%`,
  "--zone-w": `${(CARD_LABEL_ZONE.width / CARD_LABEL_ZONE.canvas[0]) * 100}%`,
  "--zone-h": `${(CARD_LABEL_ZONE.height / CARD_LABEL_ZONE.canvas[1]) * 100}%`,
  "--art-ratio": `${CARD_LABEL_ZONE.canvas[0]} / ${CARD_LABEL_ZONE.canvas[1]}`,
} as CSSProperties;

/** P6-07-09: a 5.5 × 3.5 inch confirmation card, one to a sheet. */
export function PrintCardPage() {
  const { kind = "", id = "" } = useParams();
  const passport = usePassport();
  const card = cardFor(kind, id, passport);
  useDocumentTitle(card ? pageTitle(`${card.kind}: ${card.title}`) : NOT_FOUND_TITLE);
  if (!card) return <PassportNotFound />;
  return (
    <div className="space-y-6">
      {/* The card is its own page size; margins are inside the card. */}
      <style>{"@page { size: 5.5in 3.5in; margin: 0; }"}</style>
      <PrintControls hint="The card prints on a 5.5 × 3.5 inch page. In the print dialog, keep the scale at 100% or choose “Actual size”." />
      {/*
        At card size the text is set in the art's label zone, in ink on its
        paper, and scales with the card (container units), so what fits on the
        printed card fits at every width from 30rem. Narrower than that the
        text follows the art, in the theme's colours.
      */}
      <div style={cardZone} className="@container w-full max-w-[5.5in] print:w-[5.5in] print:max-w-none">
        <article aria-labelledby="card-title" className="relative flex flex-col gap-3 text-ff-text @[30rem]:block @[30rem]:aspect-(--art-ratio) print:h-[3.5in] print:aspect-auto">
          <PassportArt id={card.art} size={420} className="h-auto w-full @[30rem]:absolute @[30rem]:inset-0 @[30rem]:h-full" />
          <div
            data-label-zone
            className="min-w-0 space-y-[0.35em] @[30rem]:absolute @[30rem]:left-(--zone-x) @[30rem]:top-(--zone-y) @[30rem]:h-(--zone-h) @[30rem]:w-(--zone-w) @[30rem]:px-[0.6em] @[30rem]:py-[0.4em] @[30rem]:text-[2.3cqw] @[30rem]:leading-snug @[30rem]:text-ff-art-ink"
          >
            <p className="font-mono text-meta uppercase tracking-wide @[30rem]:text-[0.75em]">{card.kind}</p>
            <h1 id="card-title" className="font-display text-card font-bold text-ff-heading [overflow-wrap:anywhere] @[30rem]:text-[1.45em] @[30rem]:leading-tight @[30rem]:text-ff-art-ink">
              {card.title}
            </h1>
            <p className="[overflow-wrap:anywhere]">{card.identifier}</p>
            <p>{card.version}</p>
            <p className="[overflow-wrap:anywhere]">{card.outcome}</p>
            {card.draft && <p className="font-semibold">{DRAFT_LABEL}</p>}
            <p className="text-caption @[30rem]:text-[0.75em]">Noir Forge · Faultline Frontier · Internal learning record · not a certification</p>
          </div>
        </article>
      </div>
    </div>
  );
}
