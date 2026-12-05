import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

export type CalloutVariant = "tip" | "important" | "warning";

const VARIANTS: Record<CalloutVariant, { label: string; icon: IconName; edge: string; tone: string }> = {
  tip: { label: "Tip", icon: "info", edge: "border-l-ff-accent", tone: "text-ff-accent" },
  important: { label: "Important", icon: "breaker", edge: "border-l-ff-danger", tone: "text-ff-danger" },
  warning: { label: "Warning", icon: "warning", edge: "border-l-ff-warning", tone: "text-ff-warning" },
};

type CalloutProps = {
  variant: CalloutVariant;
  /** Overrides the visible label (defaults to "Tip", "Important" or "Warning"). */
  label?: string;
  /** Element to render; `aside` for lesson callouts, `div` inside other text. */
  as?: "aside" | "div";
  role?: "note";
  children: ReactNode;
  className?: string;
};

/**
 * Tip, important and warning callouts. The variant is always shown as a
 * visible text label with an icon, so it never relies on the edge colour.
 * The label text stays in body colour (the status colours are 3:1 only,
 * which suits the icon and the edge but not text).
 */
export function Callout({ variant, label, as: Element = "aside", role, children, className = "" }: CalloutProps) {
  const { label: defaultLabel, icon, edge, tone } = VARIANTS[variant];
  return (
    <Element
      role={role}
      className={`min-w-0 rounded-control border border-l-4 border-ff-border bg-ff-surface p-4 [overflow-wrap:anywhere] ${edge} ${className}`}
    >
      <p className="mb-1 inline-flex items-center gap-2 font-mono text-meta font-medium uppercase">
        <Icon name={icon} className={`size-4 ${tone}`} />
        {label ?? defaultLabel}
      </p>
      <div>{children}</div>
    </Element>
  );
}
