import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "./Button";

type CopyState = "idle" | "copied" | "failed";

const LANGUAGE_LABELS: Record<string, string> = {
  python: "Python",
  sql: "SQL",
};

type CodeBlockProps = {
  code: string;
  language: string;
  /** Shown under the example when the content has one. */
  explanation?: string;
  /** The rendered source, e.g. highlighted. Copy always uses `code`, byte for byte. */
  children?: ReactNode;
  /** Shown under the code, before the explanation: e.g. line notes. */
  notes?: ReactNode;
};

/**
 * A code example: language label, a Copy button that copies the exact
 * source and announces "Copied" politely, and a dark code surface that
 * scrolls on its own so long lines never widen the page.
 */
export function CodeBlock({ code, language, explanation, children, notes }: CodeBlockProps) {
  const [copy, setCopy] = useState<CopyState>("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copyCode = async () => {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(code);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
    timer.current = window.setTimeout(() => setCopy("idle"), 2500);
  };

  return (
    <figure className="min-w-0 rounded-panel border border-ff-border bg-ff-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1">
        <figcaption className="font-mono text-meta uppercase text-ff-muted">
          {LANGUAGE_LABELS[language] ?? language}
        </figcaption>
        <div className="flex items-center gap-2">
          <span aria-live="polite" className="text-caption text-ff-muted">
            {copy === "copied" ? "Copied" : copy === "failed" ? "Copy failed. Select the code and copy it." : ""}
          </span>
          <Button
            variant="tertiary"
            icon={copy === "copied" ? "check" : "copy"}
            onClick={copyCode}
            aria-label={`Copy ${LANGUAGE_LABELS[language] ?? language} code`}
            className="px-2"
          >
            Copy
          </Button>
        </div>
      </div>

      {/* Focusable so keyboard users can scroll long lines (WCAG 2.1.1). */}
      <pre
        tabIndex={0}
        className="overflow-x-auto bg-ff-code-surface p-4 font-mono text-code text-ff-code-text"
      >
        <code>{children ?? code}</code>
      </pre>

      {notes}
      {explanation && <p className="px-4 py-3 text-caption">{explanation}</p>}
    </figure>
  );
}
