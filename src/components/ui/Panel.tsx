import type { HTMLAttributes, ReactNode } from "react";

type PanelElement = "div" | "section" | "article" | "aside" | "li" | "figure";

export type PanelProps = HTMLAttributes<HTMLElement> & {
  /** Semantic element; choose `section` or `article` with a heading. */
  as?: PanelElement;
  /** `elevated` for a panel inside another panel. */
  tone?: "surface" | "elevated";
  /** Optional artwork or figure above the content (no fixed height). */
  media?: ReactNode;
  children: ReactNode;
};

const TONES = {
  surface: "bg-ff-surface",
  elevated: "bg-ff-elevated",
} as const;

/**
 * Surface, 1px border, 12px radius, 16–24px padding. Never a fixed height:
 * content decides, so long titles and translated text wrap.
 */
export function Panel({
  as: Element = "div",
  tone = "surface",
  media,
  className = "",
  children,
  ...rest
}: PanelProps) {
  return (
    <Element
      {...rest}
      className={`min-w-0 rounded-panel border border-ff-border p-4 sm:p-6 ${TONES[tone]} ${className}`}
    >
      {media && <div className="-mx-4 -mt-4 mb-4 overflow-hidden rounded-t-panel sm:-mx-6 sm:-mt-6">{media}</div>}
      {children}
    </Element>
  );
}
