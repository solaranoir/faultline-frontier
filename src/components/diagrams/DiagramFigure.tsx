import { useId, type ReactNode } from "react";

type DiagramFigureProps = {
  title: string;
  description: string;
  /** Renders the SVG, given the ids it must use for its accessible name and description. */
  children: (ids: { titleId: string; descriptionId: string; markerPrefix: string }) => ReactNode;
};

/**
 * Shared frame for every schematic (#85): a visible title, the SVG named by
 * that title and described by the prose equivalent, and the prose itself
 * under a disclosure. The SVG scales with its container and scrolls inside
 * its own box when the screen is narrower than it can read, never the page.
 */
export function DiagramFigure({ title, description, children }: DiagramFigureProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  return (
    <figure className="min-w-0 space-y-2 rounded-panel border border-ff-border bg-ff-surface p-4">
      <figcaption id={titleId} className="text-caption font-semibold text-ff-heading">
        {title}
      </figcaption>
      {/* Focusable so keyboard users can scroll a diagram wider than the screen. */}
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-labelledby={titleId}>
        {children({ titleId, descriptionId, markerPrefix: id.replace(/:/g, "") })}
      </div>
      <details className="text-caption text-ff-muted">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ff-text">
          Text description
        </summary>
        <p id={descriptionId} className="max-w-reading">
          {description}
        </p>
      </details>
    </figure>
  );
}
