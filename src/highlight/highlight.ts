/**
 * A small syntax highlighter for the lessons' Python and SQL (decided in
 * issue 239: in-house, no new dependency). It only labels spans of text: the
 * tokens always join back to exactly the input, and anything it doesn't
 * recognise stays plain, so it can never change or garble the code.
 *
 * It's a lexer, not a parser. Known simplifications:
 * - f-string replacement fields are part of the string.
 * - Soft keywords (`match`, `case`, `type`, `_`) stay plain, because they
 *   are also common names.
 * - `@` is a decorator only when it starts a line; elsewhere it's the
 *   matrix-multiply operator.
 */

export type TokenType =
  | "keyword"
  | "builtin"
  | "string"
  | "comment"
  | "number"
  | "decorator"
  | "definition"
  | "plain";

export type Token = { type: TokenType; text: string };

export type HighlightLanguage = "python" | "sql";

const PYTHON_KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break",
  "class", "continue", "def", "del", "elif", "else", "except", "finally",
  "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal",
  "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
]);

const PYTHON_BUILTINS = new Set([
  "abs", "all", "any", "bool", "bytearray", "bytes", "callable", "dict",
  "dir", "divmod", "enumerate", "filter", "float", "frozenset", "getattr",
  "hasattr", "hash", "id", "int", "isinstance", "issubclass", "iter", "len",
  "list", "map", "max", "min", "next", "object", "open", "print", "property",
  "range", "repr", "reversed", "round", "set", "setattr", "slice", "sorted",
  "staticmethod", "classmethod", "str", "sum", "super", "tuple", "type",
  "vars", "zip", "self", "cls",
  // Exceptions the lessons raise and catch.
  "BaseException", "Exception", "ExceptionGroup", "BaseExceptionGroup",
  "ArithmeticError", "AssertionError", "AttributeError", "ConnectionError",
  "KeyError", "IndexError", "LookupError", "NotImplementedError", "OSError",
  "RuntimeError", "StopIteration", "StopAsyncIteration", "TimeoutError",
  "TypeError", "ValueError", "ZeroDivisionError", "KeyboardInterrupt",
  "NotImplemented", "Ellipsis",
]);

const SQL_KEYWORDS = new Set([
  "add", "all", "alter", "and", "as", "asc", "begin", "between", "by",
  "case", "check", "commit", "conflict", "constraint", "create", "cross",
  "default", "delete", "desc", "distinct", "do", "drop", "else", "end",
  "exists", "for", "foreign", "from", "full", "group", "having", "if", "in",
  "index", "inner", "insert", "into", "is", "join", "key", "left", "like",
  "limit", "not", "nothing", "null", "offset", "on", "or", "order", "outer",
  "primary", "references", "returning", "right", "rollback", "select", "set",
  "skip", "locked", "table", "then", "transaction", "union", "unique",
  "update", "using", "values", "when", "where", "with",
  "integer", "int", "bigint", "text", "varchar", "boolean", "timestamp",
  "timestamptz", "serial", "true", "false",
]);

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/y;
const PY_NUMBER =
  /(?:0[xX][0-9a-fA-F_]+|0[oO][0-7_]+|0[bB][01_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?[jJ]?)/y;
const SQL_NUMBER = /\d+(?:\.\d+)?/y;
const STRING_PREFIX = /(?:[rRbBuUfF]|[rR][bBfF]|[bBfF][rR])?(?='|")/y;

/** Split `code` into labelled tokens. Unknown languages come back as one plain token. */
export function highlight(code: string, language: string): Token[] {
  const tokens =
    language === "python" ? tokenizePython(code) : language === "sql" ? tokenizeSql(code) : [plain(code)];
  return merge(tokens.filter((token) => token.text.length > 0));
}

/** The same tokens split at line breaks, for renderers that work line by line. The newlines are dropped. */
export function highlightLines(code: string, language: string): Token[][] {
  const lines: Token[][] = [[]];
  for (const token of highlight(code, language)) {
    token.text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ type: token.type, text: part });
    });
  }
  return lines;
}

function plain(text: string): Token {
  return { type: "plain", text };
}

function merge(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    const last = out[out.length - 1];
    if (last && last.type === token.type && token.type === "plain") last.text += token.text;
    else out.push({ ...token });
  }
  return out;
}

function matchAt(pattern: RegExp, code: string, at: number): string | null {
  pattern.lastIndex = at;
  const match = pattern.exec(code);
  return match && match[0].length > 0 ? match[0] : null;
}

function atLineStart(code: string, at: number): boolean {
  for (let index = at - 1; index >= 0; index--) {
    const char = code[index];
    if (char === "\n") return true;
    if (char !== " " && char !== "\t") return false;
  }
  return true;
}

/** End of a Python string starting at `at` (after any prefix): handles triple quotes and escapes. */
function pythonStringEnd(code: string, at: number, raw: boolean): number {
  const quote = code[at];
  const triple = code.startsWith(quote.repeat(3), at);
  const delimiter = triple ? quote.repeat(3) : quote;
  let index = at + delimiter.length;
  while (index < code.length) {
    if (code[index] === "\\") {
      // A raw string still can't end on an escaped quote.
      index += raw && code[index + 1] !== quote && code[index + 1] !== "\\" ? 1 : 2;
      continue;
    }
    if (!triple && code[index] === "\n") return index; // Unterminated: stop at the line's end.
    if (code.startsWith(delimiter, index)) return index + delimiter.length;
    index++;
  }
  return code.length;
}

function tokenizePython(code: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let previousWord = "";

  while (index < code.length) {
    const char = code[index];

    if (char === "#") {
      const end = code.indexOf("\n", index);
      const stop = end === -1 ? code.length : end;
      tokens.push({ type: "comment", text: code.slice(index, stop) });
      index = stop;
      continue;
    }

    const prefix = matchAt(STRING_PREFIX, code, index) ?? (char === "'" || char === '"' ? "" : null);
    if (prefix !== null && !isIdentifierChar(code[index - 1])) {
      const quoteAt = index + prefix.length;
      const end = pythonStringEnd(code, quoteAt, /r/i.test(prefix));
      tokens.push({ type: "string", text: code.slice(index, end) });
      index = end;
      previousWord = "";
      continue;
    }

    if (char === "@" && atLineStart(code, index)) {
      const name = matchAt(/@[A-Za-z_][A-Za-z0-9_.]*/y, code, index);
      if (name) {
        tokens.push({ type: "decorator", text: name });
        index += name.length;
        continue;
      }
    }

    const word = matchAt(IDENTIFIER, code, index);
    if (word) {
      const afterDot = previousNonSpace(code, index) === ".";
      let type: TokenType = "plain";
      if (previousWord === "def" || previousWord === "class") type = "definition";
      else if (afterDot) type = "plain";
      else if (PYTHON_KEYWORDS.has(word)) type = "keyword";
      else if (PYTHON_BUILTINS.has(word)) type = "builtin";
      tokens.push({ type, text: word });
      index += word.length;
      previousWord = word;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      const number = matchAt(PY_NUMBER, code, index);
      if (number && /\d/.test(number)) {
        tokens.push({ type: "number", text: number });
        index += number.length;
        previousWord = "";
        continue;
      }
    }

    tokens.push(plain(char));
    if (char !== " " && char !== "\t") previousWord = "";
    index++;
  }
  return tokens;
}

function tokenizeSql(code: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < code.length) {
    const char = code[index];

    if (code.startsWith("--", index)) {
      const end = code.indexOf("\n", index);
      const stop = end === -1 ? code.length : end;
      tokens.push({ type: "comment", text: code.slice(index, stop) });
      index = stop;
      continue;
    }

    if (code.startsWith("/*", index)) {
      const end = code.indexOf("*/", index + 2);
      const stop = end === -1 ? code.length : end + 2;
      tokens.push({ type: "comment", text: code.slice(index, stop) });
      index = stop;
      continue;
    }

    if (char === "'") {
      let end = index + 1;
      while (end < code.length) {
        if (code[end] === "'" && code[end + 1] === "'") end += 2; // '' is an escaped quote.
        else if (code[end] === "'") {
          end++;
          break;
        } else end++;
      }
      tokens.push({ type: "string", text: code.slice(index, end) });
      index = end;
      continue;
    }

    const word = matchAt(IDENTIFIER, code, index);
    if (word) {
      tokens.push({ type: SQL_KEYWORDS.has(word.toLowerCase()) ? "keyword" : "plain", text: word });
      index += word.length;
      continue;
    }

    const number = matchAt(SQL_NUMBER, code, index);
    if (number) {
      tokens.push({ type: "number", text: number });
      index += number.length;
      continue;
    }

    tokens.push(plain(char));
    index++;
  }
  return tokens;
}

function isIdentifierChar(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z0-9_]/.test(char);
}

function previousNonSpace(code: string, at: number): string | undefined {
  for (let index = at - 1; index >= 0; index--) {
    if (code[index] !== " " && code[index] !== "\t") return code[index];
  }
  return undefined;
}
