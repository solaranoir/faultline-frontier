import type { ReactNode } from "react";

import { highlight, type TokenType } from "../../highlight/highlight";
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

/** The highlighted source, or null so the caller shows plain text if anything goes wrong. */
function highlighted(code: string, language: string): ReactNode {
  try {
    const tokens = highlight(code, language);
    if (tokens.map((token) => token.text).join("") !== code) return null;
    return tokens.map((token, index) =>
      token.type === "plain" ? (
        token.text
      ) : (
        <span key={index} data-token={token.type} className={TOKEN_CLASSES[token.type]}>
          {token.text}
        </span>
      )
    );
  } catch {
    return null;
  }
}

type CodeExampleProps = {
  code: string;
  language: string;
  explanation?: string;
};

/**
 * A Field Manual code example (#97): the shared code block with in-house
 * highlighting (decided in issue 239). React escapes every token, the Copy
 * button copies the exact source, and anything the highlighter can't handle
 * falls back to plain text. Nothing is executed.
 */
export function CodeExample({ code, language, explanation }: CodeExampleProps) {
  return (
    <CodeBlock code={code} language={language} explanation={explanation}>
      {highlighted(code, language) ?? code}
    </CodeBlock>
  );
}
