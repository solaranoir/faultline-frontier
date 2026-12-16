import type { ReactNode } from "react";

import type { DefinitionStatus, EvidenceRule, Rule } from "../../passport/definitions";
import type { Evaluation, Status } from "../../passport/rules";
import { Icon } from "../ui/Icon";
import { passportArt } from "./art";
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
