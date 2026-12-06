
import type { ContentBlock } from "../../schemas/lesson";
import { Callout } from "../ui/Callout";
import { CodeBlock } from "../ui/CodeBlock";

type LessonContentProps = {
  blocks: ContentBlock[];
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

