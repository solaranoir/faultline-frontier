/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { MONACO_COMMENT, MONACO_THEMES } from "./monaco-themes";
import { THEMES, type Theme } from "./theme";

/**
 * WCAG 2.2 AA contrast for every colour pair the UI uses, in both themes,
 * read from the tokens in src/index.css. docs/design/contrast.md lists the
 * same pairs with their ratios.
 */
const css = readFileSync(resolve("src/index.css"), "utf8");
const html = readFileSync(resolve("index.html"), "utf8");

function tokensIn(block: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const [, name, value] of block.matchAll(/--color-ff-([a-z-]+):\s*(#[0-9a-fA-F]{6});/g)) {
    tokens[name] = value.toLowerCase();
  }
  return tokens;
}

function blockAfter(marker: string): string {
  const start = css.indexOf(marker);
  if (start === -1) throw new Error(`Missing ${marker} in index.css`);
  return css.slice(start, css.indexOf("}", start));
}

const tokens: Record<Theme, Record<string, string>> = {
  midnight: tokensIn(blockAfter("@theme {")),
  "high-noon": tokensIn(blockAfter(':root[data-theme="high-noon"] {')),
};
const noScriptLight = tokensIn(blockAfter(":root:not([data-theme]) {"));

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const ROLES = [
  "background", "surface", "elevated", "text", "muted", "border", "accent",
  "accent-foreground", "heading", "focus", "success", "warning", "danger",
  "code-surface", "code-text", "track", "progress", "selected",
  "syntax-keyword", "syntax-builtin", "syntax-string", "syntax-number",
  "syntax-comment", "syntax-decorator", "syntax-definition",
];

/** [foreground role, background role, minimum ratio, where it is used] */
const PAIRS: [string, string, number, string][] = [
  // Text: 4.5:1
  ["text", "background", 4.5, "body text"],
  ["text", "surface", 4.5, "text in panels"],
  ["text", "elevated", 4.5, "text in nested panels and inputs"],
  ["text", "selected", 4.5, "pressed filters, chosen quiz options"],
  ["muted", "background", 4.5, "summaries, helper text"],
  ["muted", "surface", 4.5, "metadata in panels"],
  ["muted", "elevated", 4.5, "metadata in nested panels"],
  ["heading", "background", 4.5, "page and section headings"],
  ["heading", "surface", 4.5, "headings in panels"],
  ["accent", "background", 4.5, "links, eyebrows"],
  ["accent", "surface", 4.5, "links and secondary buttons in panels"],
  ["accent", "elevated", 4.5, "simulation state label"],
  ["accent-foreground", "accent", 4.5, "primary buttons"],
  ["code-text", "code-surface", 4.5, "code blocks, test output"],
  // Syntax highlighting (issue 239): code surfaces are dark in both themes, so one palette serves both.
  ["syntax-keyword", "code-surface", 4.5, "highlighted keywords"],
  ["syntax-builtin", "code-surface", 4.5, "highlighted builtins"],
  ["syntax-string", "code-surface", 4.5, "highlighted strings"],
  ["syntax-number", "code-surface", 4.5, "highlighted numbers"],
  ["syntax-comment", "code-surface", 4.5, "highlighted comments"],
  ["syntax-decorator", "code-surface", 4.5, "highlighted decorators"],
  ["syntax-definition", "code-surface", 4.5, "names after def and class"],
  // Non-text UI: 3:1
  ["border", "background", 3, "panel and control edges, progress track outline"],
  ["border", "surface", 3, "control edges in panels"],
  ["border", "elevated", 3, "control edges in nested panels"],
  ["focus", "background", 3, "focus ring"],
  ["focus", "surface", 3, "focus ring in panels"],
  ["focus", "elevated", 3, "focus ring in nested panels"],
  ["focus", "selected", 3, "focus ring next to a selected option"],
  ["progress", "track", 3, "progress fill against its track"],
  ["accent", "selected", 3, "selected option border"],
  ["success", "surface", 3, "accepted result edge"],
  ["warning", "surface", 3, "warning callout and rejected result edge"],
  ["warning", "elevated", 3, "simulation explanation edge"],
  ["danger", "surface", 3, "important callout and error edge"],
];

describe("theme tokens", () => {
  it.each(THEMES)("%s defines every role", (theme) => {
    expect(Object.keys(tokens[theme]).sort()).toEqual([...ROLES].sort());
  });

  it("uses High Noon for a light OS when JavaScript has not set a theme", () => {
    expect(noScriptLight).toEqual(tokens["high-noon"]);
  });

  it("keeps the pre-paint theme-color values in index.html in step", () => {
    expect(html).toContain(tokens["high-noon"].background);
    expect(html).toContain(tokens.midnight.background);
  });

  it.each(THEMES)("%s Monaco background is its code-surface token", (theme) => {
    expect(MONACO_THEMES[theme].background.toLowerCase()).toBe(tokens[theme]["code-surface"]);
  });
});

describe("passport art label colours (issue 115)", () => {
  // The art is the same in both themes, so the text set in its label zones is too.
  const art = tokensIn(blockAfter("Brand constants"));

  it("sets ink on the cards' paper at 4.5:1", () => {
    expect(contrast(art["art-ink"], art["art-paper"])).toBeGreaterThanOrEqual(4.5);
  });

  it("sets the cover's title in paper on its cloth at 4.5:1", () => {
    expect(contrast(art["art-paper"], art["art-cloth"])).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(THEMES)("%s contrast", (theme) => {
  const t = tokens[theme];

  it.each(PAIRS)("%s on %s meets %s:1 (%s)", (fg, bg, minimum) => {
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(minimum);
  });

  it("the progress track alone is below 3:1, so it carries a border outline", () => {
    // Documents why index.css outlines <progress>; see docs/design/contrast.md.
    expect(contrast(t.track, t.background)).toBeLessThan(3);
    expect(contrast(t.border, t.background)).toBeGreaterThanOrEqual(3);
  });

  it("Monaco comments and default text meet 4.5:1 on the editor background", () => {
    const background = MONACO_THEMES[theme].background;
    expect(contrast(MONACO_COMMENT, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#D4D4D4", background)).toBeGreaterThanOrEqual(4.5);
  });
});
