/// <reference types="node" />
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { summarize } from "./module-types";
import { learningPath as fullPath } from "./registry";

/**
 * catalog.json is the learning trail without lesson content (#405). It is
 * generated from the full registry; regenerate it after any content change:
 *
 *   UPDATE_CONTENT_CATALOG=1 npx vitest run src/content/catalog.test.ts
 */
const FIXTURE = resolve("src/content/catalog.json");
const expected = fullPath.map(summarize);

if (process.env.UPDATE_CONTENT_CATALOG) {
  writeFileSync(FIXTURE, `${JSON.stringify(expected, null, 2)}\n`);
}

describe("the content catalog", () => {
  it("matches the full registry, in trail order (regenerate with UPDATE_CONTENT_CATALOG=1)", () => {
    expect(JSON.parse(readFileSync(FIXTURE, "utf8"))).toEqual(JSON.parse(JSON.stringify(expected)));
  });

  it("stays under 80 KB gzipped: it is in every page's shared bundle", () => {
    const bytes = gzipSync(JSON.stringify(expected)).length;
    console.log(`MEASURE content catalog: ${(bytes / 1024).toFixed(1)} KB gzipped for ${expected.length} modules (budget 80 KB)`);
    expect(bytes).toBeLessThan(80 * 1024);
  });
});
