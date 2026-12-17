import type { CSSProperties, ReactNode } from "react";

import type { DefinitionStatus, EvidenceRule, Rule } from "../../passport/definitions";
import type { Evaluation, Status } from "../../passport/rules";
import { INSPECTOR_QUERY, useMediaQuery } from "../atlas/use-media-query";
import { Icon } from "../ui/Icon";
import { TextLink } from "../ui/lists";
import { passportArt, type LabelZone } from "./art";
import { usePassport } from "./passport-state";
import type { Known } from "./selectors";
import { NOT_FOUND_TITLE, useDocumentTitle } from "../ui/use-document-title";
import { PASSPORT_PATH } from "./paths";
import { activityLabel, DRAFT_LABEL, itemLabel, ruleText, STATUS_ICONS, STATUS_LABELS } from "./labels";

/** A rule's or award's status, as words and an icon: never colour alone. */
export function StatusLabel({ status, prefix }: { status: Status; prefix?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-caption font-semibold text-ff-text">
      <Icon name={STATUS_ICONS[status]} />
      {prefix && <span className="sr-only">{prefix} </span>}
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Says a definition can't be earned yet, in words. Published definitions show nothing. */
export function DraftBadge({ status }: { status: DefinitionStatus }) {
  if (status === "published") return null;
  const text = status === "retired" ? "Retired: kept for reference" : DRAFT_LABEL;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ff-border px-2 py-0.5 text-caption text-ff-muted">
      <Icon name="lock" />
      {text}
    </span>
  );
}

/** Decorative art beside its text; nothing when the piece doesn't exist. */
export function PassportArt({ id, size, className = "" }: { id: string; size: number; className?: string }) {
  const url = passportArt(id);
  if (!url) return null;
  return <img src={url} alt="" width={size} height={size} loading="lazy" className={`shrink-0 ${className}`} />;
}

/**
 * Art with live text set in its label zone (artist brief, rule 3; issue 115).
 * The zone's position comes from the art's own units, so the text sits
 * exactly where the art leaves room for it at any size. The art itself stays
 * decorative. `zoneClassName` styles the zone: its type size should scale
 * with the art (container units), so what fits at one size fits at all.
 */
export function LabelledArt({ id, zone, className = "", zoneClassName = "", children }: { id: string; zone: LabelZone; className?: string; zoneClassName?: string; children: ReactNode }) {
  const url = passportArt(id);
  const [width, height] = zone.canvas;
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  const style = {
    "--zone-x": percent(zone.x, width),
    "--zone-y": percent(zone.y, height),
    "--zone-w": percent(zone.width, width),
    "--zone-h": percent(zone.height, height),
    "--art-ratio": `${width} / ${height}`,
  } as CSSProperties;
  return (
    <div style={style} className={`@container relative ${className}`}>
      {url && <img src={url} alt="" className="block h-auto w-full" />}
      <div data-label-zone className={`absolute left-(--zone-x) top-(--zone-y) h-(--zone-h) w-(--zone-w) ${zoneClassName}`}>
        {children}
      </div>
    </div>
  );
}

const isGroup = (rule: Rule): rule is Extract<Rule, { children: readonly Rule[] }> =>
  rule.type === "all" || rule.type === "any" || rule.type === "at-least";

/** The items or activities an evidence rule still needs, in words. */
function Missing({ rule, missing }: { rule: EvidenceRule; missing: readonly string[] }) {
  if (missing.length === 0) return null;
  const label = (unit: string) => (rule.distinct === "activity" ? activityLabel(unit) : itemLabel(rule.match, unit));
  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-caption text-ff-accent underline underline-offset-4">
        Not shown yet ({missing.length})
      </summary>
      <ul className="ml-4 list-disc space-y-1 text-caption [overflow-wrap:anywhere]">
        {missing.map((unit) => (
          <li key={unit}>{label(unit)}</li>
        ))}
      </ul>
    </details>
  );
}

/**
 * A requirement and its evaluation, as a nested list (P6-05-08, P6-06-05,
 * P6-06-07): each rule's status in words, what it asks for, and what is
 * still missing. The rule and its evaluation are walked together.
 */
export function RequirementTree({ rule, evaluation, children }: { rule: Rule; evaluation: Evaluation; children?: ReactNode }) {
  return (
    <ul className="space-y-3">
      <RequirementNode rule={rule} evaluation={evaluation} />
      {children}
    </ul>
  );
}

function RequirementNode({ rule, evaluation }: { rule: Rule; evaluation: Evaluation }) {
  const evidence = rule.type === "evidence" ? rule : undefined;
  return (
    <li className="min-w-0 border-l-2 border-ff-border pl-3">
      <StatusLabel status={evaluation.status} prefix="Status:" />
      <p className="text-body [overflow-wrap:anywhere]">{ruleText(evaluation, evidence ?? {})}</p>
      {evidence && evaluation.missing && <Missing rule={evidence} missing={evaluation.missing} />}
      {isGroup(rule) && evaluation.children && (
        <ul className="mt-2 space-y-3">
          {rule.children.map((child, index) => (
            <RequirementNode key={child.id} rule={child} evaluation={evaluation.children![index]} />
          ))}
        </ul>
      )}
    </li>
  );
}


export function Heading({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-lesson-title font-bold text-ff-heading [overflow-wrap:anywhere]">{children}</h1>;
}

/** What a page shows when the evaluation isn't known (P6-06-11): unknown progress is not empty progress. */
export function Unknown({ evaluation }: { evaluation: ReturnType<typeof usePassport>["evaluation"] }) {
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
export function WithEvaluation({ render }: { render: (evaluation: Known) => ReactNode }) {
  const { evaluation } = usePassport();
  return evaluation.status === "known" ? render(evaluation) : <Unknown evaluation={evaluation} />;
}

/** A list with an inspector: side by side from 1024px, the inspector alone below that when one is open. */
export function ListWithInspector({ list, inspector, backTo, backLabel }: { list: ReactNode; inspector?: ReactNode; backTo: string; backLabel: string }) {
  const wide = useMediaQuery(INSPECTOR_QUERY);
  if (!inspector) return <>{list}</>;
  if (!wide) {
    return (
      <div className="space-y-4">
        <p>
          <TextLink to={backTo} className="inline-flex min-h-11 items-center">{backLabel}</TextLink>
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

/** An unknown passport id: say so, and offer the overview. */
export function PassportNotFound() {
  useDocumentTitle(NOT_FOUND_TITLE);
  return (
    <div className="space-y-4">
      <Heading>Not in the passport</Heading>
      <p className="text-body">This page isn't part of the Field Passport. The link may be old or mistyped.</p>
      <p>
        <TextLink to={PASSPORT_PATH} className="inline-flex min-h-11 items-center">Go to the passport overview</TextLink>
      </p>
    </div>
  );
}
