import { Fragment, type ReactNode } from "react";

import { lessonDiagrams, type LessonDiagram } from "../../content/diagrams";
import type { ResolvedPresentation } from "../../content/presentation";
import type { ContentBlock } from "../../schemas/lesson";
import { Ring } from "../diagrams/Ring";
import { Schematic } from "../diagrams/Schematic";
import { SequenceDiagram } from "../diagrams/SequenceDiagram";
import { Timeline } from "../diagrams/Timeline";
import { Callout } from "../ui/Callout";
import { CodeExample } from "./CodeExample";

/**
 * Lead-ins that the lessons already write, and the style each gets (#97,
 * freeze decision 16: the journal style is only for scenarios, observations
 * and takeaways). The words stay exactly as written; only the styling changes.
 */
const JOURNAL_LEAD_INS = ["MISSION:", "Frontier scenario:"];
const FIELD_NOTE_LEAD_INS = ["INTERVIEW:"];
const TAKEAWAY_LEAD_IN = "PRINCIPLE:";

const leadIn = (text: string, options: readonly string[]) => options.find((option) => text.startsWith(option));

/** Text with its lead-in in bold. The text is unchanged. */
function LeadIn({ text, lead }: { text: string; lead: string }) {
  return (
    <>
      <strong className="font-semibold text-ff-heading">{lead}</strong>
      {text.slice(lead.length)}
    </>
  );
}

const PARAGRAPH = "max-w-reading whitespace-pre-wrap text-body [overflow-wrap:anywhere]";

function TextBlock({ content, heading }: { content: string; heading?: { id: string; opener: string } }) {
  if (heading) {
    // A numbered section opener ("1. Consistent hashing.") becomes the section's heading;
    // the rest of the paragraph follows it. Together they are the block's exact text.
    const rest = content.slice(heading.opener.length).trimStart();
    return (
      <div id={heading.id} tabIndex={-1} className="scroll-mt-6 space-y-3 focus:outline-none">
        <h2 className="font-display text-section font-bold text-ff-heading [overflow-wrap:anywhere]">{heading.opener}</h2>
        {rest && <p className={PARAGRAPH}>{rest}</p>}
      </div>
    );
  }

  const journal = leadIn(content, JOURNAL_LEAD_INS);
  if (journal) {
    return (
      <div data-style="journal" className="rounded-panel border border-ff-border bg-ff-elevated p-5">
        <p className={PARAGRAPH}>
          <LeadIn text={content} lead={journal} />
        </p>
      </div>
    );
  }

  const note = leadIn(content, FIELD_NOTE_LEAD_INS);
  if (note) {
    return (
      <div data-style="field-note" className="rounded-panel border border-dashed border-ff-border p-5">
        <p className={PARAGRAPH}>
          <LeadIn text={content} lead={note} />
        </p>
      </div>
    );
  }

  return <p className={PARAGRAPH}>{content}</p>;
}

function BlockView({ block, heading }: { block: ContentBlock; heading?: { id: string; opener: string } }) {
  switch (block.type) {
    case "text":
      return <TextBlock content={block.content} heading={heading} />;
    case "code":
      return <CodeExample code={block.code} language={block.language} explanation={block.explanation} />;
    case "callout": {
      const takeaway = block.content.startsWith(TAKEAWAY_LEAD_IN);
      return (
        <Callout variant={block.variant} label={takeaway ? "Takeaway" : undefined}>
          <p className="max-w-reading whitespace-pre-wrap">
            {takeaway ? <LeadIn text={block.content} lead={TAKEAWAY_LEAD_IN} /> : block.content}
          </p>
        </Callout>
      );
    }
  }
}

function DiagramView({ diagram }: { diagram: LessonDiagram }): ReactNode {
  switch (diagram.kind) {
    case "schematic":
      return <Schematic spec={diagram.spec} />;
    case "sequence":
      return <SequenceDiagram spec={diagram.spec} />;
    case "timeline":
      return <Timeline spec={diagram.spec} />;
    case "ring":
      return <Ring spec={diagram.spec} />;
  }
}

type ManualRendererProps = {
  blocks: readonly ContentBlock[];
  presentation: ResolvedPresentation;
};

/**
 * The Field Manual (#97). Every block renders in its original order with its
 * original text. Presentation metadata adds section headings and anchors and
 * places reviewed diagrams after their block; entries that don't match the
 * content were already dropped by resolvePresentation, so metadata can never
 * hide or reorder content.
 */
export function ManualRenderer({ blocks, presentation }: ManualRendererProps) {
  const headings = new Map(
    presentation.sections.map((section) => [section.blockIndex, { id: section.id, opener: section.blockStart }])
  );
  return (
    <section aria-label="Lesson content" className="space-y-6">
      {blocks.map((block, index) => {
        const heading = headings.get(index);
        // A heading only when the block really opens with the opener; otherwise just the anchor.
        const usable = heading && block.type === "text" && block.content.startsWith(heading.opener) ? heading : undefined;
        return (
          <Fragment key={index}>
            {heading && !usable ? (
              <div id={heading.id} tabIndex={-1} className="scroll-mt-6 focus:outline-none">
                <BlockView block={block} />
              </div>
            ) : (
              <BlockView block={block} heading={usable} />
            )}
            {(presentation.diagramsAfter.get(index) ?? []).map(({ diagram }) => (
              <div key={diagram} id={`diagram-${diagram}`} className="scroll-mt-6">
                <DiagramView diagram={lessonDiagrams[diagram]} />
              </div>
            ))}
          </Fragment>
        );
      })}
    </section>
  );
}
