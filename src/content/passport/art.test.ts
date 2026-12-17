import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import manifest from "../../../docs/design/phase6/passport-art/manifest.json";
import { CARD_LABEL_ZONE, COVER_LABEL_ZONE } from "../../components/passport/art";

/**
 * Field Passport artwork (7.6, issue 115). The commissioned art lives in
 * passport-art/art/ exactly as delivered; these tests hold every file to the
 * artist brief's hard constraints, and the release check below fails while
 * the manifest still points at any kit placeholder.
 */

const ROOT = "docs/design/phase6/passport-art";
const PLACEHOLDERS = "docs/design/phase6/assets";
const SVG = "http://www.w3.org/2000/svg";

const INK = "#11191F";
const PAPER = "#FFF7EA";
const PAGE_LIGHT = "#F9E8D3";
const NEUTRALS = [INK, PAPER, PAGE_LIGHT];

type Kind =
  | "cover"
  | "stamp"
  | "endorsement"
  | "qualification"
  | "seal"
  | "card"
  | "capstone";

const CANVAS: Record<
  Kind,
  { viewBox: string; maxGzip: number; count: number }
> = {
  cover: { viewBox: "0 0 240 340", maxGzip: 5000, count: 1 },
  stamp: { viewBox: "0 0 160 160", maxGzip: 2500, count: 6 },
  endorsement: { viewBox: "0 0 160 160", maxGzip: 2500, count: 6 },
  qualification: { viewBox: "0 0 160 160", maxGzip: 2500, count: 7 },
  seal: { viewBox: "0 0 160 160", maxGzip: 2500, count: 5 },
  card: { viewBox: "0 0 420 270", maxGzip: 5000, count: 3 },
  capstone: { viewBox: "0 0 160 160", maxGzip: 2500, count: 1 },
};

/** Label zones the site sets live text into: exactly as in the templates. */
const LABEL_ZONE: Partial<Record<Kind, Record<string, string>>> = {
  cover: { x: "28", y: "228", width: "184", height: "64", fill: "#1C2B34" },
  card: { x: "164", y: "24", width: "232", height: "222", fill: PAPER },
};

const BR = ["#C65332"];
const SB = ["#278C8C"];
const DC = ["#B58A55", "#8A6436"];
const PF = ["#E9A33C", "#9A6412"];
const FG = ["#705944"];
const LO = ["#1C2B34"];
const BRASS = ["#E9A33C"];
const NAVY_BRASS = ["#1C2B34", "#E9A33C"];
const TEAL = ["#17696B"];

/** The brief's file table: each piece's `<title>` and its own colours. */
const BRIEF: Record<string, [title: string, colours: string[]]> = {
  "passport-cover": ["Field Passport cover", NAVY_BRASS],
  "stamp-breaker-ridge": ["Breaker Ridge stamp", BR],
  "stamp-signal-basin": ["Signal Basin stamp", SB],
  "stamp-deadlock-canyon": ["Deadlock Canyon stamp", DC],
  "stamp-phantom-flats": ["Phantom Flats stamp", PF],
  "stamp-the-forge": ["The Forge stamp", FG],
  "stamp-the-last-outpost": ["The Last Outpost stamp", LO],
  "endorsement-breaker-ridge": ["Breaker Ridge endorsement", BR],
  "endorsement-signal-basin": ["Signal Basin endorsement", SB],
  "endorsement-deadlock-canyon": ["Deadlock Canyon endorsement", DC],
  "endorsement-phantom-flats": ["Phantom Flats endorsement", PF],
  "endorsement-the-forge": ["The Forge endorsement", FG],
  "endorsement-the-last-outpost": ["The Last Outpost endorsement", LO],
  "qualification-br": ["Resilience Engineering", BR],
  "qualification-sb": ["Distributed Communications", SB],
  "qualification-dc": ["Concurrency Engineering", DC],
  "qualification-pf": ["Data Integrity Engineering", PF],
  "qualification-fg": ["Python Systems Engineering", FG],
  "qualification-lo": ["Observability & Diagnostics", LO],
  "qualification-xt": ["Distributed Systems Reliability & Testing", NAVY_BRASS],
  "seal-surviving-the-cascade": ["Surviving the Cascade seal", BRASS],
  "seal-integrity-trail": ["The Integrity Trail seal", BRASS],
  "seal-concurrent-frontier": ["The Concurrent Frontier seal", BRASS],
  "seal-signals-in-the-dark": ["Signals in the Dark seal", BRASS],
  "seal-reliability-engineers-trail": [
    "The Reliability Engineer's Trail seal",
    BRASS,
  ],
  "card-qualification": ["Qualification confirmation card", TEAL],
  "card-experiment": ["Experiment confirmation card", TEAL],
  "card-expedition": ["Expedition confirmation card", TEAL],
  "meridian-blackout": ["Meridian Blackout insignia", NAVY_BRASS],
};

type Entry = {
  id: string;
  kind: Kind;
  title: string;
  file: string;
  alt: string;
};
const entries = manifest as Entry[];

const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const parse = (text: string) =>
  new DOMParser().parseFromString(text, "image/svg+xml");
const SHAPES = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "use",
]);
const FORBIDDEN = [
  "text",
  "tspan",
  "textPath",
  "image",
  "style",
  "script",
  "filter",
  "mask",
  "foreignObject",
  "a",
  "font",
];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("the passport manifest", () => {
  it("lists the brief's 29 pieces once each, with the frozen counts per kind", () => {
    expect(entries.map((e) => e.id).sort()).toEqual(Object.keys(BRIEF).sort());
    for (const [kind, { count }] of Object.entries(CANVAS)) {
      expect(
        entries.filter((e) => e.kind === kind),
        kind,
      ).toHaveLength(count);
    }
  });

  it("gives every piece alt text that names it", () => {
    for (const e of entries) {
      expect(e.title.trim(), e.id).not.toBe("");
      expect(e.alt.length, e.id).toBeGreaterThan(e.title.length);
      expect(e.alt.toLowerCase(), e.id).toContain(e.title.toLowerCase());
    }
  });

  it("release check: no entry still uses a kit placeholder", () => {
    // The placeholders in phase6/assets bake in text and share silhouettes
    // (decision issue 369); only the commissioned art may ship.
    for (const e of entries) {
      expect(e.file, e.id).toBe(`art/${e.id}.svg`);
      expect(read(e.file), e.id).not.toBe(
        readFileSync(join(PLACEHOLDERS, `${e.id}.svg`), "utf8"),
      );
    }
    expect(readdirSync(join(ROOT, "art")).sort()).toEqual(
      entries.map((e) => `${e.id}.svg`).sort(),
    );
  });
});

describe.each(entries)("$file", ({ id, kind, file }) => {
  const text = read(file);
  const doc = parse(text);
  const root = doc.documentElement;
  const [title, colours] = BRIEF[id];

  it("parses, on its template's canvas", () => {
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(root.namespaceURI).toBe(SVG);
    expect(root.getAttribute("viewBox")).toBe(CANVAS[kind].viewBox);
  });

  it("has exactly title, defs and the art group at the top, and the brief's title", () => {
    expect(
      [...root.children].map((c) => `${c.localName}${c.id ? `#${c.id}` : ""}`),
    ).toEqual(["title", "defs", "g#art"]);
    expect(root.querySelector("title")?.textContent?.trim()).toBe(title);
  });

  it("has no text, raster, style, filter or external reference", () => {
    for (const tag of FORBIDDEN)
      expect(root.getElementsByTagName(tag), tag).toHaveLength(0);
    expect(text).not.toMatch(/href="(?!#)/);
    expect(text).not.toMatch(/base64/);
  });

  it("prefixes its ids and points url() only into its own defs", () => {
    const ids = [...root.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of ids)
      if (i !== "art" && i !== "label-zone")
        expect(i.startsWith(`${id}-`), i).toBe(true);
    const defs = new Set(
      [...root.querySelectorAll("defs [id]")].map((e) => e.id),
    );
    const refs = [...text.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map(
      (m) => m[1] ?? m[2],
    );
    for (const r of refs) expect(defs.has(r), r).toBe(true);
  });

  it("uses only its own colours and the shared neutrals", () => {
    const allowed = new Set(
      [...colours, ...NEUTRALS].map((c) => c.toUpperCase()),
    );
    const used = new Set(
      [...text.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toUpperCase()),
    );
    for (const c of used) expect(allowed.has(c), c).toBe(true);
  });

  it("is outlined in ink with a paper rim, so its edge reads on both page colours", () => {
    const first = [...root.querySelector("g#art")!.querySelectorAll("*")].find(
      (e) => SHAPES.has(e.localName),
    )!;
    expect(first.getAttribute("fill")?.toUpperCase()).toBe(PAPER);
    expect(first.getAttribute("stroke")?.toUpperCase()).toBe(INK);
    expect(Number(first.getAttribute("stroke-width"))).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("keeps every printed line at least 0.75 units wide", () => {
    for (const m of text.matchAll(/stroke-width="([\d.]+)"/g))
      expect(Number(m[1])).toBeGreaterThanOrEqual(0.75);
  });

  it("stays within its gzipped size cap", () => {
    expect(gzipSync(text, { level: 9 }).length).toBeLessThanOrEqual(
      CANVAS[kind].maxGzip,
    );
  });

  if (LABEL_ZONE[kind]) {
    it("keeps the label zone exactly as templated, with nothing painted over it", () => {
      const zone = root.querySelector("#label-zone");
      expect(zone?.localName).toBe("rect");
      for (const [attr, value] of Object.entries(LABEL_ZONE[kind]!)) {
        expect(zone!.getAttribute(attr)?.toUpperCase(), attr).toBe(
          value.toUpperCase(),
        );
      }
      const all = [...root.querySelectorAll("*")];
      const after = all
        .slice(all.indexOf(zone!) + 1)
        .filter((e) => SHAPES.has(e.localName));
      expect(after).toHaveLength(0);
    });
  }
});

describe("the set", () => {
  it("fits the 60 KB passport budget gzipped", () => {
    const total = entries.reduce(
      (sum, e) => sum + gzipSync(read(e.file), { level: 9 }).length,
      0,
    );
    expect(total).toBeLessThanOrEqual(60_000);
  });

  it("has edges at least 3:1 against both page colours", () => {
    // The ink outline carries the edge on the light page, the paper rim on the dark one.
    expect(contrast(INK, PAGE_LIGHT)).toBeGreaterThanOrEqual(3);
    expect(contrast(PAPER, INK)).toBeGreaterThanOrEqual(3);
  });

  it("draws Phantom Flats and Deadlock Canyon lines in their darker shades (3:1 on paper)", () => {
    for (const line of ["#9A6412", "#8A6436"])
      expect(contrast(line, PAPER), line).toBeGreaterThanOrEqual(3);
    for (const id of [
      "stamp-phantom-flats",
      "endorsement-phantom-flats",
      "stamp-deadlock-canyon",
      "endorsement-deadlock-canyon",
    ]) {
      const text = read(`art/${id}.svg`);
      const base = id.includes("phantom") ? "#E9A33C" : "#B58A55";
      expect(text.toUpperCase(), id).not.toMatch(
        new RegExp(`STROKE="${base}"`),
      );
    }
  });
});

describe("label zones the site sets text in (issue 115)", () => {
  it.each([
    ["passport-cover", COVER_LABEL_ZONE],
    ["card-qualification", CARD_LABEL_ZONE],
    ["card-expedition", CARD_LABEL_ZONE],
    ["card-experiment", CARD_LABEL_ZONE],
  ] as const)("%s's zone is where the page puts the text", (id, zone) => {
    const svg = read(`art/${id}.svg`);
    const rect = /<rect id="label-zone" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg);
    expect(rect?.slice(1).map(Number)).toEqual([zone.x, zone.y, zone.width, zone.height]);
    expect(svg).toContain(`viewBox="0 0 ${zone.canvas[0]} ${zone.canvas[1]}"`);
  });
});
