import { describe, expect, it } from "vitest";

import { learningPath } from "../content/registry";
import { highlight, highlightLines, type Token, type TokenType } from "./highlight";

const join = (tokens: Token[]) => tokens.map((token) => token.text).join("");
const of = (type: TokenType, tokens: Token[]) => tokens.filter((token) => token.type === type).map((token) => token.text);

const lessonBlocks = learningPath.flatMap(({ lesson }) =>
  lesson.content.flatMap((block, index) =>
    block.type === "code" ? [{ name: `${lesson.slug} block ${index}`, code: block.code, language: block.language }] : []
  )
);
const starters = learningPath.flatMap(({ challenge }) =>
  challenge ? [{ name: `${challenge.id} starter`, code: challenge.starterCode, language: "python" }] : []
);

describe("highlight: never changes the code", () => {
  it("covers every lesson code block (Python and SQL; HTTP and JSON since issue 338, shown as plain text)", () => {
    expect(lessonBlocks.length).toBeGreaterThan(200);
    expect(new Set(lessonBlocks.map((block) => block.language))).toEqual(new Set(["python", "sql", "http", "json"]));
  });

  it.each([...lessonBlocks, ...starters])("$name joins back to exactly its source", ({ code, language }) => {
    const tokens = highlight(code, language);
    expect(join(tokens)).toBe(code);
    expect(tokens.every((token) => token.text.length > 0)).toBe(true);
  });

  it("joins back for arbitrary text, including unterminated strings and stray quotes", () => {
    const samples = ['"', "'''", 'f"{x', "r'\\'", "@", "0x", ".", "1e", "#", "--", "/*", "'it''s", "\\", "\n\n", ""];
    for (const language of ["python", "sql"]) {
      for (const sample of samples) expect(join(highlight(sample, language))).toBe(sample);
    }
    // A cheap fuzz over characters the lexer treats specially.
    const alphabet = "ab_1.'\"#@-*/\\\n xrfBj=(e+";
    let seed = 7;
    for (let run = 0; run < 400; run++) {
      let text = "";
      for (let index = 0; index < 30; index++) {
        seed = (seed * 1103515245 + 12345) % 2 ** 31;
        text += alphabet[seed % alphabet.length];
      }
      expect(join(highlight(text, "python"))).toBe(text);
      expect(join(highlight(text, "sql"))).toBe(text);
    }
  });

  it("leaves an unknown language as one plain token", () => {
    expect(highlight("fn main() {}", "rust")).toEqual([{ type: "plain", text: "fn main() {}" }]);
  });
});

describe("highlight: Python", () => {
  it("labels keywords, builtins, definitions, numbers and comments", () => {
    const tokens = highlight("async def fetch(n):\n    return len(range(n)) + 0x1F  # done", "python");
    expect(of("keyword", tokens)).toEqual(["async", "def", "return"]);
    expect(of("definition", tokens)).toEqual(["fetch"]);
    expect(of("builtin", tokens)).toEqual(["len", "range"]);
    expect(of("number", tokens)).toEqual(["0x1F"]);
    expect(of("comment", tokens)).toEqual(["# done"]);
  });

  it("names the class being defined, and treats self and exceptions as builtins", () => {
    const tokens = highlight("class Breaker(Exception):\n    def open(self): raise ValueError()", "python");
    expect(of("definition", tokens)).toEqual(["Breaker", "open"]);
    expect(of("builtin", tokens)).toEqual(["Exception", "self", "ValueError"]);
  });

  it("handles string prefixes, triple quotes and escapes", () => {
    const code = 'a = f"{x}" + rb\'\\d\' + "say \\"hi\\"" + """two\nlines"""';
    expect(of("string", highlight(code, "python"))).toEqual(['f"{x}"', "rb'\\d'", '"say \\"hi\\""', '"""two\nlines"""']);
  });

  it("keeps # and keywords inside strings as part of the string", () => {
    const tokens = highlight('print("# not a comment, if True")', "python");
    expect(of("comment", tokens)).toEqual([]);
    expect(of("keyword", tokens)).toEqual([]);
    expect(of("string", tokens)).toEqual(['"# not a comment, if True"']);
  });

  it("stops an unterminated single-quoted string at the end of its line", () => {
    const tokens = highlight("x = 'oops\ny = 1", "python");
    expect(of("string", tokens)).toEqual(["'oops"]);
    expect(of("number", tokens)).toEqual(["1"]);
  });

  it("treats @ as a decorator only at the start of a line", () => {
    const tokens = highlight("@functools.lru_cache\ndef f(a, b):\n    return a @ b", "python");
    expect(of("decorator", tokens)).toEqual(["@functools.lru_cache"]);
  });

  it("doesn't colour attributes or names that merely contain a keyword", () => {
    const tokens = highlight("queue.print(item.list, format_in, is_open)", "python");
    expect(of("keyword", tokens)).toEqual([]);
    expect(of("builtin", tokens)).toEqual([]);
  });

  it("leaves soft keywords as plain names", () => {
    expect(of("keyword", highlight("match = case = type_ = 1", "python"))).toEqual([]);
  });

  it("reads decimals, exponents, underscores and complex numbers, but not digits inside names", () => {
    const tokens = highlight("x2 = 1_000 + 2.5e-3 + .5 + 3j", "python");
    expect(of("number", tokens)).toEqual(["1_000", "2.5e-3", ".5", "3j"]);
  });
});

describe("highlight: SQL", () => {
  it("labels keywords case-insensitively, strings with escaped quotes, numbers and both comment styles", () => {
    const tokens = highlight(
      "-- claim one job\nSELECT id FROM jobs WHERE note = 'it''s' /* hint */ LIMIT 1 for update skip locked;",
      "sql"
    );
    expect(of("comment", tokens)).toEqual(["-- claim one job", "/* hint */"]);
    expect(of("keyword", tokens)).toEqual(["SELECT", "FROM", "WHERE", "LIMIT", "for", "update", "skip", "locked"]);
    expect(of("string", tokens)).toEqual(["'it''s'"]);
    expect(of("number", tokens)).toEqual(["1"]);
  });
});

describe("highlightLines", () => {
  it("splits multi-line tokens at line breaks and keeps empty lines", () => {
    const lines = highlightLines('s = """a\n\nb"""\nx = 1', "python");
    expect(lines).toHaveLength(4);
    expect(lines[0].at(-1)).toEqual({ type: "string", text: '"""a' });
    expect(lines[1]).toEqual([]);
    expect(lines[2]).toEqual([{ type: "string", text: 'b"""' }]);
    expect(of("number", lines[3])).toEqual(["1"]);
  });

  it("has one line per source line for every lesson block", () => {
    for (const { code, language } of lessonBlocks) {
      const lines = highlightLines(code, language);
      expect(lines.map((line) => join(line))).toEqual(code.split("\n"));
    }
  });
});
