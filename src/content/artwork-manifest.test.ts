/// <reference types="node" />
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { learningPath } from "./registry";

/**
 * Mission artwork (#71). Every lesson resolves to art through the chain
 * (approved mission art, then its family fallback), and no path in the
 * manifest points at a missing file. Only approved art names a `mission`
 * file; a pending `missionTarget` is never treated as a live image.
 *
 * Run from the repository root (Vitest's default).
 */
const ASSETS = resolve("docs/design/phase2/assets");
const THUMBNAIL_LIMIT = 100 * 1024;
// Family and category fallbacks are hand-drawn SVGs (#225).
const FALLBACK_LIMIT = 10 * 1024;

type Entry = {
  family: string;
  fallback: string;
  missionTarget: string;
  status: "approved" | "pending-original-art";
  mission?: string;
  thumbnail?: string;
  bytes?: { mission: number; thumbnail: number };
};

const manifest = JSON.parse(readFileSync(resolve(ASSETS, "asset-manifest.json"), "utf8")) as Record<
  string,
  Entry
>;
const asset = (path: string) => resolve(ASSETS, path);

describe("mission artwork manifest", () => {
  it("has an entry for every lesson, and none for lessons that don't exist", () => {
    const slugs = learningPath.map((module) => module.lesson.slug).sort();
    expect(Object.keys(manifest).sort()).toEqual(slugs);
  });

  it.each(learningPath.map((module) => [module.lesson.slug]))("%s resolves to existing art", (slug) => {
    const entry = manifest[slug];
    expect(existsSync(asset(entry.fallback)), `fallback ${entry.fallback}`).toBe(true);

    if (entry.status !== "approved") {
      expect(entry.mission, "only approved art names a mission file").toBeUndefined();
      return;
    }
    for (const path of [entry.mission!, entry.thumbnail!]) {
      expect(existsSync(asset(path)), path).toBe(true);
    }
    expect(entry.mission).toBe(entry.missionTarget);
    expect(statSync(asset(entry.mission!)).size).toBe(entry.bytes?.mission);
    expect(statSync(asset(entry.thumbnail!)).size).toBe(entry.bytes?.thumbnail);
    expect(entry.bytes!.thumbnail).toBeLessThan(THUMBNAIL_LIMIT);
  });

  it.each(["families", "categories"].flatMap((dir) => readdirSync(asset(dir)).map((file) => [`${dir}/${file}`])))(
    "fallback %s is a small, text-free SVG",
    (path) => {
      const svg = readFileSync(asset(path), "utf8");
      expect(statSync(asset(path)).size).toBeLessThan(FALLBACK_LIMIT);
      expect(svg).not.toMatch(/<(text|image|script)\b/);
    }
  );

  it("lists lessons still on their family fallback", () => {
    const pending = Object.entries(manifest)
      .filter(([, entry]) => entry.status !== "approved")
      .map(([slug, entry]) => `${slug} (${entry.family})`);
    if (pending.length > 0) {
      console.warn(`Mission art pending for ${pending.length} lessons; they use the family fallback:\n  ${pending.join("\n  ")}`);
    }
    expect(pending.length).toBeLessThanOrEqual(learningPath.length);
  });
});
