import type { ReactNode } from "react";

/** The id every page's <main> carries, so the skip link has a target. */
export const MAIN_ID = "main";

/**
 * The first tab stop on every page. Hidden until focused, then shown at the
 * top-left over the header.
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_ID}`}
      className="sr-only rounded-control bg-ff-accent px-4 py-3 font-semibold text-ff-accent-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
    >
      Skip to main content
    </a>
  );
}

const WIDTHS = {
  reading: "max-w-3xl",
  standard: "max-w-4xl",
  wide: "max-w-6xl",
} as const;

type PageMainProps = {
  /** reading: lessons and quizzes; standard: catalog and challenges; wide: labs. */
  width?: keyof typeof WIDTHS;
  className?: string;
  children: ReactNode;
};

/**
 * Responsive page shell: one <main> per page, the skip-link target,
 * side padding that keeps content off the edges from 320px up, and no
 * fixed widths, so it reflows at 200% zoom without horizontal scrolling.
 */
export function PageMain({ width = "standard", className = "", children }: PageMainProps) {
  return (
    <main
      id={MAIN_ID}
      tabIndex={-1}
      className={`mx-auto w-full min-w-0 px-4 py-10 focus:outline-none sm:px-8 ${WIDTHS[width]} ${className}`}
    >
      {children}
    </main>
  );
}
