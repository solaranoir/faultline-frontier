
import type { ContentBlock } from "../../schemas/lesson";

type LessonContentProps = {
  blocks: ContentBlock[];
};

const calloutStyles = {
  tip: "border-ff-accent",
  warning: "border-ff-warning",
  important: "border-ff-danger",
} as const;

function ContentBlockView({
  block,
}: {
  block: ContentBlock;
}) {
  switch (block.type) {
    case "text":
      return (
        <p className="max-w-reading whitespace-pre-wrap text-body">
          {block.content}
        </p>
      );

    case "code":
      return (
        <figure className="rounded-panel border border-ff-border bg-ff-surface">
          <figcaption className="px-4 py-2 font-mono text-meta uppercase text-ff-muted">
            {block.language}
          </figcaption>

          {/* Focusable so keyboard users can scroll long lines (WCAG 2.1.1). */}
          <pre
            tabIndex={0}
            className="overflow-x-auto bg-ff-code-surface p-4 font-mono text-code text-ff-code-text"
          >
            <code>{block.code}</code>
          </pre>

          {block.explanation && (
            <p className="px-4 py-3 text-caption">
              {block.explanation}
            </p>
          )}
        </figure>
      );

    case "callout":
      return (
        <aside
          className={`rounded-control border-l-4 bg-ff-surface p-4 ${calloutStyles[block.variant]}`}
        >
          <p className="mb-1 font-mono text-meta font-medium uppercase">

            {block.variant}
          </p>
          <p>{block.content}</p>
        </aside>
      );
  }
}

export function LessonContent({
  blocks,
}: LessonContentProps) {
  return (
    <section
      aria-label="Lesson content"
      className="space-y-6"
    >
      {blocks.map((block, index) => (
        <ContentBlockView key={index} block={block} />
      ))}
    </section>
  );
}

