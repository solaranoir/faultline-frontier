import { Fragment, type ReactNode } from "react";

import type { PresentationAnnotation } from "../../content/presentation";
import { highlightLines, type Token, type TokenType } from "../../highlight/highlight";
import { CodeBlock } from "../ui/CodeBlock";

/** Colour reinforces the token; it never carries meaning alone (the code reads the same without it). */
const TOKEN_CLASSES: Record<Exclude<TokenType, "plain">, string> = {
  keyword: "text-ff-syntax-keyword",
  builtin: "text-ff-syntax-builtin",
  string: "text-ff-syntax-string",
  number: "text-ff-syntax-number",
  comment: "text-ff-syntax-comment italic",
  decorator: "text-ff-syntax-decorator",
  definition: "text-ff-syntax-definition font-semibold",
};

/** The source as lines of tokens; plain lines if the highlighter fails or loses a character. */
function lines(code: string, language: string): Token[][] {
  try {
    const highlighted = highlightLines(code, language);
    if (highlighted.map((line) => line.map((token) => token.text).join("")).join("\n") === code) return highlighted;
  } catch {
    // Fall through to plain text.
  }
  return code.split("\n").map((text) => (text ? [{ type: "plain" as const, text }] : []));
}

function renderTokens(tokens: readonly Token[]): ReactNode {
  return tokens.map((token, index) =>
    token.type === "plain" ? (
      <Fragment key={index}>{token.text}</Fragment>
    ) : (
      <span key={index} data-token={token.type} className={TOKEN_CLASSES[token.type]}>
        {token.text}
      </span>
    )
  );
}

type CodeExampleProps = {
  code: string;
  language: string;
  explanation?: string;
  /** Validated line notes from the presentation registry, in line order. */
  annotations?: readonly PresentationAnnotation[];
};

/**
 * A Field Manual code example (#97): the shared code block with in-house
 * highlighting (decided in issue 239). React escapes every token, the Copy
 * button copies the exact source, and anything the highlighter can't handle
 * falls back to plain text. Nothing is executed.
 *
 * Annotated lines get a marked edge, and the notes are listed under the code
 * by line number, so nothing depends on colour or hover and the code text
 * itself stays exactly the source.
 */
export function CodeExample({ code, language, explanation, annotations = [] }: CodeExampleProps) {
  const noted = new Set(annotations.map((annotation) => annotation.line));
  const rendered = lines(code, language).map((tokens, index, all) => {
    const line = index + 1;
    return (
      <Fragment key={index}>
        {noted.has(line) ? (
          <span
            data-annotated-line={line}
            className="-mx-4 inline-block min-w-[calc(100%+2rem)] bg-ff-syntax-decorator/15 px-4 shadow-[inset_3px_0_0_var(--color-ff-syntax-decorator)]"
          >
            {renderTokens(tokens)}
          </span>
        ) : (
          renderTokens(tokens)
        )}
        {index < all.length - 1 && "\n"}
      </Fragment>
    );
  });

  const notes =
    annotations.length > 0 ? (
      <ol aria-label="Notes on this code" className="space-y-1 border-t border-ff-border px-4 py-3 text-caption">
        {annotations.map((annotation) => (
          <li key={annotation.line}>
            <span className="font-mono font-semibold">Line {annotation.line}:</span> {annotation.note}
          </li>
        ))}
      </ol>
    ) : undefined;

  return (
    <CodeBlock code={code} language={language} explanation={explanation} notes={notes}>
      {rendered}
    </CodeBlock>
  );
}
