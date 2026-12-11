/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Shared UI uses the semantic tokens from src/index.css only (#69): no hex
 * literals and no raw Tailwind palette colours in src/components.
 */
// Vitest runs from the repository root.
const COMPONENTS = resolve("src/components");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const PALETTE =
  /\b(?:bg|text|border(?:-[trblxy])?|accent|outline|stroke|fill|ring|decoration|from|to|via|divide|placeholder|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black|frontier)\b/g;

describe("no raw colours in src/components", () => {
  const files = sourceFiles(COMPONENTS);

  it("finds the component sources", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(files.map((file) => [relative(COMPONENTS, file), file]))(
    "%s uses semantic tokens only",
    (_name, file) => {
      const source = readFileSync(file, "utf8");
      expect(source.match(HEX) ?? []).toEqual([]);
      expect(source.match(PALETTE) ?? []).toEqual([]);
    }
  );
});
