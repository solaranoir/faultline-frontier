type DefinitionProps = {
  term: string;
  /** The lesson's own text, unchanged. */
  text: string;
};

/**
 * A lesson paragraph that defines a term, shown as a definition (#97, freeze
 * item 14). Both the term and the text come from the lesson, the term as it
 * appears in the text; nothing is hidden behind hover.
 */
export function Definition({ term, text }: DefinitionProps) {
  return (
    <dl data-style="definition" className="rounded-panel border border-l-4 border-ff-border border-l-ff-accent bg-ff-surface p-4">
      <dt className="font-mono text-meta font-medium uppercase">Definition: {term}</dt>
      <dd className="mt-1 max-w-reading whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</dd>
    </dl>
  );
}
