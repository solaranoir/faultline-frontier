
import type { ContentBlock } from "../../schemas/lesson";
import { Callout } from "../ui/Callout";
import { CodeBlock } from "../ui/CodeBlock";

type LessonContentProps = {
  blocks: ContentBlock[];
  /** Section anchors by block index (the Field Index's targets, #86). */
  anchors?: ReadonlyMap<number, string>;
};

function ContentBlockView({
  block,
}: {
  block: ContentBlock;
}) {
  switch (block.type) {
    case "text":
      return (
        <p className="max-w-reading whitespace-pre-wrap text-body [overflow-wrap:anywhere]">
          {block.content}
        </p>
      );

    case "code":
      return (
        <CodeBlock
          code={block.code}
          language={block.language}
          explanation={block.explanation}
        />
      );

    case "callout":
      return (
        <Callout variant={block.variant}>
          <p className="max-w-reading">{block.content}</p>
        </Callout>
      );
  }
}

export function LessonContent({
  blocks,
  anchors,
}: LessonContentProps) {
  return (
    <section
      aria-label="Lesson content"
      className="space-y-6"
    >
      {blocks.map((block, index) => {
        const anchor = anchors?.get(index);
        return anchor ? (
          // Focusable so the Field Index can move focus here; scroll-margin keeps it off the top edge.
          <div key={index} id={anchor} tabIndex={-1} className="scroll-mt-6 focus:outline-none">
            <ContentBlockView block={block} />
          </div>
        ) : (
          <ContentBlockView key={index} block={block} />
        );
      })}
    </section>
  );
}

