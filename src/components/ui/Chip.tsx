import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

type ChipProps = {
  /** Decorative icon; the chip's text carries the meaning. */
  icon?: IconName;
  /** Visually hidden prefix for context, e.g. "Difficulty:". */
  srLabel?: string;
  children: ReactNode;
  className?: string;
};

/**
 * Metadata as text (category, difficulty, duration). Never colour alone.
 * Render inside a list (`ChipList`) when there are several.
 */
export function Chip({ icon, srLabel, children, className = "" }: ChipProps) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border border-ff-border bg-ff-surface px-3 py-1 font-mono text-meta [overflow-wrap:anywhere] ${className}`}
    >
      {icon && <Icon name={icon} />}
      {srLabel && <span className="sr-only">{srLabel} </span>}
      <span>{children}</span>
    </span>
  );
}

/** A labelled list of chips that wraps on narrow screens. */
export function ChipList({ label, children }: { label: string; children: ReactNode[] }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {children.map((child, index) => (
        <li key={index} className="max-w-full">
          {child}
        </li>
      ))}
    </ul>
  );
}
