import type { ReactNode } from "react";

type CodeComparisonProps = {
  labels: readonly [string, string];
  /** The two code examples, in lesson order. */
  children: readonly [ReactNode, ReactNode];
};

/**
 * Two of the lesson's own snippets side by side (#97): columns where there is
 * room, stacked otherwise, always in lesson order. Only the labels are
 * authored; there is no computed or invented diff.
 */
export function CodeComparison({ labels, children }: CodeComparisonProps) {
  return (
    <div role="group" aria-label={`Comparison: ${labels[0]} and ${labels[1]}`} className="grid min-w-0 gap-4 xl:grid-cols-2">
      {labels.map((label, index) => (
        <div key={label} className="min-w-0 space-y-2">
          <p className="font-semibold text-ff-heading [overflow-wrap:anywhere]">{label}</p>
          {children[index]}
        </div>
      ))}
    </div>
  );
}
