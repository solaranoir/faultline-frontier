import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";

import { routes } from "../../content/atlas/routes";
import { LEVEL_LABELS, LEVELS } from "../../passport/definitions";
import { awardStanding } from "../../passport/rules";
import { Icon } from "../ui/Icon";
import { TextLink } from "../ui/lists";
import { Panel } from "../ui/Panel";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { endorsementArtId, qualificationArtId } from "./art";
import { competencyTitle, IMPORTED_AWARD_LABEL, levelLabel } from "./labels";
import { DraftBadge, PassportArt, RequirementTree, StatusLabel } from "./PassportParts";
import { usePassport } from "./passport-state";
import {
  AWARDS_PATH,
  COMPETENCIES_PATH,
  competencyPath,
  PASSPORT_PATH,
  QUALIFICATIONS_PATH,
  qualificationPath,
  SEALS_PATH,
  STAMPS_PATH,
} from "./paths";
import { AWARD_KIND_LABELS, awardsNewestFirst, competencyGroups, current, definitionTitle, levelCounts, metCount, type Known } from "./selectors";
import { INSPECTOR_QUERY, useMediaQuery } from "../atlas/use-media-query";

/**
 * The passport's six views (7.6, issue 91; P6-06-02 to -09, -11). Each
 * renders from the evaluator's output for this browser's saved progress:
 * nothing is mocked. Every status is text.
 */

const pageTitle = (section: string) => `${section} · Field Passport`;

function Heading({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]">{children}</h1>;
}

const ALL_DRAFT_NOTE =
  "Every stamp, endorsement, qualification and seal is still a draft under review, so nothing can be earned yet. Each one shows what it will ask for and what your saved work already meets.";

/** What a page shows when the evaluation isn't known (P6-06-11): unknown progress is not empty progress. */
function Unknown({ evaluation }: { evaluation: ReturnType<typeof usePassport>["evaluation"] }) {
  if (evaluation.status === "invalid") {
    return (
      <p className="text-body">
        The passport's definitions didn't pass their checks, so nothing is evaluated. This is a fault in Faultline Frontier, not in your work.
      </p>
    );
  }
  return <p className="text-body">Nothing is shown as met or missing until your saved progress can be read.</p>;
}

/** Runs `render` with a known evaluation, or says why there isn't one. */
function WithEvaluation({ render }: { render: (evaluation: Known) => ReactNode }) {
  const { evaluation } = usePassport();
  return evaluation.status === "known" ? render(evaluation) : <Unknown evaluation={evaluation} />;
}

const allDraft = () => [...current.competencies, ...current.qualifications, ...current.stamps, ...current.seals].every((each) => each.status !== "published");

/** P6-06-02: the overview. */
export function OverviewPage() {
  useDocumentTitle(pageTitle("Overview"));
  const { ledger } = usePassport();
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <PassportArt id="passport-cover" size={96} className="hidden sm:block" />
        <div className="space-y-2">
          <Heading>Your Field Passport</Heading>
          <p className="text-body">
            A record of what your saved work shows you can do: territory stamps, competency endorsements, qualifications and route seals. Every lesson stays
            open whatever it says here.
          </p>
        </div>
      </div>
      {allDraft() && <p className="rounded-panel border border-ff-border bg-ff-surface p-4 text-body">{ALL_DRAFT_NOTE}</p>}
      <WithEvaluation
        render={(evaluation) => (
          <ul className="grid gap-4 sm:grid-cols-2" aria-label="Summary">
            <Panel as="li">
              <h2 className="font-display text-card font-bold">
                <Link to={COMPETENCIES_PATH} className="text-ff-accent underline underline-offset-4">
                  Competency ledger
                </Link>
              </h2>
              <ul className="mt-2 space-y-1 text-body">
                {levelCounts(evaluation).map(({ level, count }) => (
                  <li key={level ?? "none"}>
                    {levelLabel(level)}: {count}
                  </li>
                ))}
              </ul>
            </Panel>
            <SummaryPanel title="Qualifications" to={QUALIFICATIONS_PATH} met={metCount(evaluation.qualifications)} total={current.qualifications.length} />
            <SummaryPanel title="Territory stamps" to={STAMPS_PATH} met={metCount(evaluation.stamps)} total={current.stamps.length} />
            <SummaryPanel title="Route seals" to={SEALS_PATH} met={metCount(evaluation.seals)} total={current.seals.length} />
          </ul>
        )}
      />
      <p className="text-body">
        <TextLink to={AWARDS_PATH}>Award history</TextLink>: {ledger.awards.length === 1 ? "1 award" : `${ledger.awards.length} awards`} recorded.
      </p>
    </div>
  );
}

function SummaryPanel({ title, to, met, total }: { title: string; to: string; met: number; total: number }) {
  return (
    <Panel as="li">
      <h2 className="font-display text-card font-bold">
        <Link to={to} className="text-ff-accent underline underline-offset-4">
          {title}
        </Link>
      </h2>
      <p className="mt-2 text-body">
        Requirements met for {met} of {total}.
      </p>
    </Panel>
  );
}

/** P6-06-03: territory stamps. */
export function StampsPage() {
  useDocumentTitle(pageTitle("Territory stamps"));
  return (
    <div className="space-y-6">
      <Heading>Territory stamps</Heading>
      <p className="text-body">A territory's stamp asks for every competency of that territory at Assessed or above.</p>
      <WithEvaluation
        render={(evaluation) => (
          <ul className="grid gap-4 md:grid-cols-2">
            {current.stamps.map((stamp) => {
              const result = evaluation.stamps[stamp.id];
              return (
                <Panel as="li" key={stamp.id} aria-labelledby={`${stamp.id}-title`}>
                  <div className="flex items-start gap-4">
                    <PassportArt id={stamp.id} size={80} />
                    <div className="min-w-0 space-y-1">
                      <h2 id={`${stamp.id}-title`} className="font-display text-card font-bold">
                        {stamp.title}
                      </h2>
                      <StatusLabel status={result.evaluation.status} prefix="Status:" />
                      <DraftBadge status={stamp.status} />
                    </div>
                  </div>
                  <div className="mt-4">
                    <RequirementTree rule={stamp.requirement} evaluation={result.evaluation} />
                  </div>
                </Panel>
              );
            })}
          </ul>
        )}
      />
    </div>
  );
}

/** A list with an inspector: side by side from 1024px, the inspector alone below that when one is open. */
function ListWithInspector({ list, inspector, backTo, backLabel }: { list: ReactNode; inspector?: ReactNode; backTo: string; backLabel: string }) {
  const wide = useMediaQuery(INSPECTOR_QUERY);
  if (!inspector) return <>{list}</>;
  if (!wide) {
    return (
      <div className="space-y-4">
        <p>
          <TextLink to={backTo}>{backLabel}</TextLink>
        </p>
        {inspector}
      </div>
    );
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0">{list}</div>
      <aside aria-label="Inspector" className="min-w-0">
        {inspector}
      </aside>
    </div>
  );
}

/** P6-06-04 and -05: the competency ledger and its inspector. */
export function CompetenciesPage() {
  const { id } = useParams();
  const selected = id === undefined ? undefined : current.competencies.find((each) => each.id === id);
  useDocumentTitle(id !== undefined && !selected ? NOT_FOUND_TITLE : pageTitle(selected ? selected.title : "Competency ledger"));
  if (id !== undefined && !selected) return <PassportNotFound />;
  return (
    <div className="space-y-6">
      <Heading>Competency ledger</Heading>
      <WithEvaluation
        render={(evaluation) => (
          <ListWithInspector
            backTo={COMPETENCIES_PATH}
            backLabel="All competencies"
            list={
              <div className="space-y-6">
                {competencyGroups().map((group) => (
                  <section key={group.domain} aria-labelledby={`domain-${group.domain}`} className="space-y-2">
                    <h2 id={`domain-${group.domain}`} className="font-display text-card font-bold">
                      {group.title}
                    </h2>
                    <ul className="space-y-1">
                      {group.competencies.map((competency) => (
                        <li key={competency.id}>
                          <Link
                            to={competencyPath(competency.id)}
                            aria-current={competency.id === selected?.id ? "page" : undefined}
                            className="flex min-h-11 flex-wrap items-center gap-x-3 rounded-control px-2 py-1 hover:bg-ff-selected aria-[current=page]:bg-ff-selected"
                          >
                            <span className={`font-semibold underline underline-offset-4 ${competency.id === selected?.id ? "text-ff-text" : "text-ff-accent"}`}>
                              {competency.title}
                            </span>
                            <span className="text-caption text-ff-text">{levelLabel(evaluation.competencies[competency.id].level)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            }
            inspector={selected && <CompetencyInspector id={selected.id} evaluation={evaluation} />}
          />
        )}
      />
    </div>
  );
}

function CompetencyInspector({ id, evaluation }: { id: string; evaluation: Known }) {
  const definition = current.competencies.find((each) => each.id === id)!;
  const result = evaluation.competencies[id];
  return (
    <Panel as="section" aria-labelledby="competency-title" className="space-y-4">
      <div className="flex items-start gap-4">
        <PassportArt id={endorsementArtId(definition.domain)} size={64} />
        <div className="min-w-0 space-y-1">
          <h2 id="competency-title" className="font-display text-card font-bold [overflow-wrap:anywhere]">
            {definition.title}
          </h2>
          <p className="text-caption text-ff-muted">
            {definition.id} · version {definition.version}
          </p>
          <p className="text-body">
            Level held: <strong>{levelLabel(result.level)}</strong>
          </p>
          <DraftBadge status={definition.status} />
        </div>
      </div>
      <p className="text-caption text-ff-muted">Levels build on each other: a level counts only when every level below it is met too.</p>
      {LEVELS.map((level) => (
        <section key={level} aria-labelledby={`level-${level}`} className="space-y-2">
          <h3 id={`level-${level}`} className="font-semibold">
            {LEVEL_LABELS[level]}
          </h3>
          <RequirementTree rule={definition.levels[level]} evaluation={result.levels[level]} />
        </section>
      ))}
    </Panel>
  );
}

/** P6-06-06 and -07: qualifications and their inspector. */
export function QualificationsPage() {
  const { id } = useParams();
  const selected = id === undefined ? undefined : current.qualifications.find((each) => each.id === id);
  useDocumentTitle(id !== undefined && !selected ? NOT_FOUND_TITLE : pageTitle(selected ? selected.title : "Qualifications"));
  if (id !== undefined && !selected) return <PassportNotFound />;
  return (
    <div className="space-y-6">
      <Heading>Qualifications</Heading>
      <p className="text-body">Each qualification asks for its competencies at Applied or above, plus practical work.</p>
      <WithEvaluation
        render={(evaluation) => (
          <ListWithInspector
            backTo={QUALIFICATIONS_PATH}
            backLabel="All qualifications"
            list={
              <ul className="space-y-2">
                {current.qualifications.map((qualification) => (
                  <li key={qualification.id}>
                    <Link
                      to={qualificationPath(qualification.id)}
                      aria-current={qualification.id === selected?.id ? "page" : undefined}
                      className="flex min-h-11 items-center gap-3 rounded-control px-2 py-1 hover:bg-ff-selected aria-[current=page]:bg-ff-selected"
                    >
                      <PassportArt id={qualificationArtId(qualification.id)} size={40} />
                      <span className="min-w-0">
                        <span
                          className={`block font-semibold underline underline-offset-4 ${qualification.id === selected?.id ? "text-ff-text" : "text-ff-accent"}`}
                        >
                          {qualification.title}
                        </span>
                        <StatusLabel status={evaluation.qualifications[qualification.id].evaluation.status} prefix="Status:" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            }
            inspector={selected && <QualificationInspector id={selected.id} evaluation={evaluation} />}
          />
        )}
      />
    </div>
  );
}

function QualificationInspector({ id, evaluation }: { id: string; evaluation: Known }) {
  const definition = current.qualifications.find((each) => each.id === id)!;
  const result = evaluation.qualifications[id];
  const { ledger } = usePassport();
  const history = ledger.awards.filter((award) => award.definitionId === id);
  return (
    <Panel as="section" aria-labelledby="qualification-title" className="space-y-4">
      <div className="flex items-start gap-4">
        <PassportArt id={qualificationArtId(id)} size={96} />
        <div className="min-w-0 space-y-1">
          <h2 id="qualification-title" className="font-display text-card font-bold [overflow-wrap:anywhere]">
            {definition.title}
          </h2>
          <p className="text-caption text-ff-muted">
            {definition.id} · version {definition.version}
          </p>
          <StatusLabel status={result.evaluation.status} prefix="Status:" />
          <DraftBadge status={definition.status} />
        </div>
      </div>
      <RequirementTree rule={definition.requirement} evaluation={result.evaluation} />
      {definition.status !== "published" && definition.draftReasons.length > 0 && (
        <section aria-labelledby="draft-reasons" className="space-y-1">
          <h3 id="draft-reasons" className="font-semibold">
            Why it's still a draft
          </h3>
          <ul className="ml-4 list-disc text-caption">
            {definition.draftReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </section>
      )}
      {history.length > 0 && (
        <p className="text-body">
          Recorded: {history.map((award) => `version ${award.version}`).join(", ")}. <TextLink to={AWARDS_PATH}>Award history</TextLink>
        </p>
      )}
    </Panel>
  );
}

/** P6-06-09: route seals, which replace the kit's expedition view (decision issue 365, item 4). */
export function SealsPage() {
  useDocumentTitle(pageTitle("Route seals"));
  return (
    <div className="space-y-6">
      <Heading>Route seals</Heading>
      <p className="text-body">A route's seal asks for every required lesson on the route completed, with its quiz passed. Supplementary labs never count.</p>
      <WithEvaluation
        render={(evaluation) => (
          <ul className="grid gap-4 md:grid-cols-2">
            {current.seals.map((seal) => {
              const result = evaluation.seals[seal.id];
              const route = routes.find((each) => each.id === seal.route);
              return (
                <Panel as="li" key={seal.id} aria-labelledby={`${seal.id}-title`}>
                  <div className="flex items-start gap-4">
                    <PassportArt id={seal.id} size={80} />
                    <div className="min-w-0 space-y-1">
                      <h2 id={`${seal.id}-title`} className="font-display text-card font-bold [overflow-wrap:anywhere]">
                        {seal.title}
                      </h2>
                      <StatusLabel status={result.evaluation.status} prefix="Status:" />
                      <DraftBadge status={seal.status} />
                      {route && (
                        <p>
                          <TextLink to={`/atlas/routes/${route.id}`}>See the route on the atlas</TextLink>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-4">
                    <RequirementTree rule={seal.requirement} evaluation={result.evaluation} />
                  </div>
                </Panel>
              );
            })}
          </ul>
        )}
      />
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** P6-06-08: award history. Awards stay when eligibility later changes; there is no expiry. */
export function AwardsPage() {
  useDocumentTitle(pageTitle("Award history"));
  const { ledger, index } = usePassport();
  // Imported awards are listed with the rest, labelled historical (decision issue 383, item 2).
  const awards = awardsNewestFirst([...ledger.awards, ...ledger.importedAwards]);
  return (
    <div className="space-y-6">
      <Heading>Award history</Heading>
      <p className="text-body">
        Awards are recorded once, when a published definition's requirements are first met, and kept even if your evidence later changes. They don't expire.
      </p>
      {awards.length === 0 ? (
        <p className="text-body">
          No awards recorded yet.{allDraft() ? " Every definition is still a draft, so none can be recorded until they're published." : ""}
        </p>
      ) : (
        <ul className="space-y-3">
          {awards.map((award) => {
            const standing = awardStanding(award, ledger, index);
            const title = award.kind === "competency" ? `${competencyTitle(award.definitionId)}: ${LEVEL_LABELS[award.level!]}` : definitionTitle(award.definitionId);
            return (
              <Panel as="li" key={`${award.origin}:${award.id}`} className="space-y-1">
                <h2 className="font-semibold [overflow-wrap:anywhere]">{title}</h2>
                <p className="text-caption text-ff-muted">
                  {AWARD_KIND_LABELS[award.kind]} · version {award.version} · recorded {dateFormat.format(new Date(award.recordedAt))}
                  {award.origin === "imported" ? ` · ${IMPORTED_AWARD_LABEL}` : ""}
                </p>
                {standing === "affected" && (
                  <p className="flex items-start gap-2 text-body">
                    <Icon name="warning" className="mt-1 shrink-0" />
                    <span>
                      <strong className="font-semibold">Affected.</strong> Evidence it was recorded with has since been deleted or is now in conflict. The record is
                      kept, with the change noted.
                    </span>
                  </p>
                )}
              </Panel>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** An unknown passport id: say so, and offer the overview. */
export function PassportNotFound() {
  useDocumentTitle(NOT_FOUND_TITLE);
  return (
    <div className="space-y-4">
      <Heading>Not in the passport</Heading>
      <p className="text-body">This page isn't part of the Field Passport. The link may be old or mistyped.</p>
      <p>
        <TextLink to={PASSPORT_PATH}>Go to the passport overview</TextLink>
      </p>
    </div>
  );
}
