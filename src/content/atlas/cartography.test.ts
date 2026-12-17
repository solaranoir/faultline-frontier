import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import manifest from "../../../docs/design/phase5/assets/cartography-manifest.json";
import { TERRITORY_IDS } from "./territories";

/**
 * Expedition Cartography (7.5, #109): the canonical manifest, and the shipped
 * SVGs built from the illustrator's delivery (cartography/art/) by
 * generate.mjs.
 */

const ASSETS = "docs/design/phase5/assets";
const GENERATOR = join(process.cwd(), "docs/design/phase5/cartography/generate.mjs");

type Generator = {
  renderAll: (art: Record<string, string>, placements: unknown) => Record<string, string>;
  readSources: () => { art: Record<string, string>; placements: unknown };
  OVERVIEW_LAYERS: string[];
  TERRITORY_LAYERS: string[];
  CALM_RADIUS: number;
};
const load = async () => (await import(/* @vite-ignore */ GENERATOR)) as Generator;

const read = (path: string) => readFileSync(join(ASSETS, path), "utf8");
const parse = (text: string) => new DOMParser().parseFromString(text, "image/svg+xml");
const FILES = ["atlas-master.svg", "symbols.svg", ...TERRITORY_IDS.map((id) => `territories/${id}.svg`)];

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

function insidePolygon([x, y]: number[], polygon: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type Box = { x1: number; y1: number; x2: number; y2: number };

/** Exact bounds of SVG path data (M L H V C S Q T Z, absolute or relative; no arcs). */
function pathBounds(d: string): Box {
  const box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  const add = (x: number, y: number) => {
    box.x1 = Math.min(box.x1, x);
    box.y1 = Math.min(box.y1, y);
    box.x2 = Math.max(box.x2, x);
    box.y2 = Math.max(box.y2, y);
  };
  // Extremes of one axis of a quadratic or cubic Bézier, endpoints included.
  const quadExtremes = (a: number, b: number, c: number) => {
    const denom = a - 2 * b + c;
    const t = denom === 0 ? -1 : (a - b) / denom;
    return t > 0 && t < 1 ? [a, c, (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c] : [a, c];
  };
  const cubicExtremes = (a: number, b: number, c: number, e: number) => {
    const values = [a, e];
    const qa = -a + 3 * b - 3 * c + e;
    const qb = 2 * (a - 2 * b + c);
    const qc = b - a;
    const roots = Math.abs(qa) < 1e-12 ? (qb === 0 ? [] : [-qc / qb]) : (() => {
      const disc = qb * qb - 4 * qa * qc;
      return disc < 0 ? [] : [(-qb + Math.sqrt(disc)) / (2 * qa), (-qb - Math.sqrt(disc)) / (2 * qa)];
    })();
    for (const t of roots) if (t > 0 && t < 1) values.push((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e);
    return values;
  };
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  let i = 0;
  let command = "M";
  let [x, y, startX, startY] = [0, 0, 0, 0];
  let [lastCtrlX, lastCtrlY, lastCommand] = [0, 0, ""];
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    const rel = command === command.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (command.toUpperCase()) {
      case "M":
        x = ox + num();
        y = oy + num();
        [startX, startY] = [x, y];
        add(x, y);
        command = rel ? "l" : "L";
        break;
      case "L":
        x = ox + num();
        y = oy + num();
        add(x, y);
        break;
      case "H":
        x = ox + num();
        add(x, y);
        break;
      case "V":
        y = oy + num();
        add(x, y);
        break;
      case "Q":
      case "T": {
        const smooth = command.toUpperCase() === "T";
        const reflect = /[QT]/i.test(lastCommand);
        const cx = smooth ? (reflect ? 2 * x - lastCtrlX : x) : ox + num();
        const cy = smooth ? (reflect ? 2 * y - lastCtrlY : y) : oy + num();
        const ex = ox + num();
        const ey = oy + num();
        const xs = quadExtremes(x, cx, ex);
        const ys = quadExtremes(y, cy, ey);
        for (const vx of xs) add(vx, y);
        for (const vy of ys) add(x, vy);
        [lastCtrlX, lastCtrlY, x, y] = [cx, cy, ex, ey];
        break;
      }
      case "C":
      case "S": {
        const smooth = command.toUpperCase() === "S";
        const reflect = /[CS]/i.test(lastCommand);
        const c1x = smooth ? (reflect ? 2 * x - lastCtrlX : x) : ox + num();
        const c1y = smooth ? (reflect ? 2 * y - lastCtrlY : y) : oy + num();
        const c2x = ox + num();
        const c2y = oy + num();
        const ex = ox + num();
        const ey = oy + num();
        for (const vx of cubicExtremes(x, c1x, c2x, ex)) add(vx, y);
        for (const vy of cubicExtremes(y, c1y, c2y, ey)) add(x, vy);
        [lastCtrlX, lastCtrlY, x, y] = [c2x, c2y, ex, ey];
        break;
      }
      case "Z":
        [x, y] = [startX, startY];
        break;
      default:
        throw new Error(`unsupported path command ${command}`);
    }
    lastCommand = command;
  }
  return box;
}

/** Inherited presentation attribute, from the element or its nearest ancestor. */
function inherited(el: Element, name: string): string | null {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const value = node.getAttribute(name);
    if (value !== null) return value;
  }
  return null;
}

/** Ink bounds of every shape under `root`, including half the stroke width. Fails on transforms. */
function inkBounds(root: Element): Box {
  const box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  for (const el of [root, ...root.querySelectorAll("*")]) {
    if (el.hasAttribute("transform")) throw new Error(`${el.tagName} has a transform; bounds would be wrong`);
    let shape: Box | null = null;
    const num = (name: string) => Number(el.getAttribute(name) ?? 0);
    if (el.tagName === "path") shape = pathBounds(el.getAttribute("d") ?? "");
    else if (el.tagName === "polygon" || el.tagName === "polyline") shape = pathBounds(`M${el.getAttribute("points")}`);
    else if (el.tagName === "line") shape = pathBounds(`M${num("x1")} ${num("y1")}L${num("x2")} ${num("y2")}`);
    else if (el.tagName === "rect") shape = { x1: num("x"), y1: num("y"), x2: num("x") + num("width"), y2: num("y") + num("height") };
    else if (el.tagName === "circle") shape = { x1: num("cx") - num("r"), y1: num("cy") - num("r"), x2: num("cx") + num("r"), y2: num("cy") + num("r") };
    else if (el.tagName === "ellipse") shape = { x1: num("cx") - num("rx"), y1: num("cy") - num("ry"), x2: num("cx") + num("rx"), y2: num("cy") + num("ry") };
    if (!shape) continue;
    const stroke = inherited(el, "stroke");
    const half = stroke && stroke !== "none" ? Number(inherited(el, "stroke-width") ?? 1) / 2 : 0;
    box.x1 = Math.min(box.x1, shape.x1 - half);
    box.y1 = Math.min(box.y1, shape.y1 - half);
    box.x2 = Math.max(box.x2, shape.x2 + half);
    box.y2 = Math.max(box.y2, shape.y2 + half);
  }
  return box;
}

/** Rounded line ends may poke past a footprint by a hair; anything visible fails. */
const FOOTPRINT_TOLERANCE = 0.1;

function expectInsideFootprint(box: Box, footprint: number[], label: string) {
  const [x1, y1, x2, y2] = footprint;
  const overhang = Math.max(x1 - box.x1, y1 - box.y1, box.x2 - x2, box.y2 - y2, 0);
  expect(overhang, `${label} landmark overhangs its footprint by ${overhang.toFixed(2)}`).toBeLessThanOrEqual(FOOTPRINT_TOLERANCE);
}

describe("path bounds helper", () => {
  it("measures lines, curve extremes and relative commands", () => {
    expect(pathBounds("M0 0L10 5H20V-3Z")).toEqual({ x1: 0, y1: -3, x2: 20, y2: 5 });
    // The quadratic's control point is at y = 10, but the curve only reaches y = 5.
    expect(pathBounds("M0 0Q5 10 10 0").y2).toBeCloseTo(5);
    expect(pathBounds("M1 1l2 2h3v-4")).toEqual({ x1: 1, y1: -1, x2: 6, y2: 3 });
    expect(pathBounds("M0 0C0 10 10 10 10 0").y2).toBeCloseTo(7.5);
  });
});

describe("canonical manifest (P5-02-01)", () => {
  it("locks the six territories' ids, regions, landmarks, colours and anchors", () => {
    expect(
      manifest.territories.map(({ id, title, region, landmark, color, anchor }) => ({
        id,
        title,
        region,
        landmark,
        color,
        anchor: [Number(anchor.x.toFixed(4)), Number(anchor.y.toFixed(4))],
      }))
    ).toEqual([
      { id: "breaker-ridge", title: "Breaker Ridge", region: "NW", landmark: "Storm Relay Station", color: "#C65332", anchor: [0.25, 0.3323] },
      { id: "signal-basin", title: "Signal Basin", region: "NE", landmark: "Great Antenna Array", color: "#278C8C", anchor: [0.6861, 0.3516] },
      { id: "deadlock-canyon", title: "Deadlock Canyon", region: "W-central", landmark: "Junction Crossing", color: "#B58A55", anchor: [0.2556, 0.6581] },
      { id: "phantom-flats", title: "Phantom Flats", region: "Central-east", landmark: "The Archive Vault", color: "#E9A33C", anchor: [0.625, 0.6387] },
      { id: "the-forge", title: "The Forge", region: "SW", landmark: "Frontier Engineering Works", color: "#705944", anchor: [0.3333, 0.8968] },
      { id: "the-last-outpost", title: "The Last Outpost", region: "SE", landmark: "Meridian Observatory", color: "#1C2B34", anchor: [0.8611, 0.7903] },
    ]);
    expect(manifest.viewBox).toEqual([0, 0, 360, 310]);
  });

  it("locks the landmark footprints: inside the outline, clear of the anchor, at most a quarter of the territory (#354)", () => {
    expect(Object.fromEntries(manifest.territories.map((t) => [t.id, t.landmarkFootprint]))).toEqual({
      "breaker-ridge": [14, 49, 94, 87],
      "signal-basin": [206, 45, 254, 101],
      "deadlock-canyon": [14, 159, 90, 196],
      "phantom-flats": [181, 141, 233, 172],
      "the-forge": [48, 233, 112, 284],
      "the-last-outpost": [294, 167, 336, 221],
    });
    for (const t of manifest.territories) {
      const [x1, y1, x2, y2] = t.landmarkFootprint;
      const area = Math.abs(t.polygon.reduce((sum, [x, y], i) => {
        const [nx, ny] = t.polygon[(i + 1) % t.polygon.length];
        return sum + x * ny - nx * y;
      }, 0)) / 2;
      expect((x2 - x1) * (y2 - y1), t.id).toBeLessThanOrEqual(area / 4);
      for (const corner of [[x1, y1], [x2, y1], [x1, y2], [x2, y2]]) expect(insidePolygon(corner, t.polygon), `${t.id} ${corner}`).toBe(true);
      const [ax, ay] = [t.anchor.x * 360, t.anchor.y * 310];
      expect(ax >= x1 && ax <= x2 && ay >= y1 && ay <= y2, `${t.id} anchor`).toBe(false);
    }
  });

  it("puts every anchor inside its own territory", () => {
    for (const t of manifest.territories) {
      expect(insidePolygon([t.anchor.x * 360, t.anchor.y * 310], t.polygon), t.id).toBe(true);
    }
  });
});

describe("shipped SVGs", () => {
  it("match the build from the delivered art byte for byte (run npm run atlas:cartography)", async () => {
    const { renderAll, readSources } = await load();
    const { art, placements } = readSources();
    const files = renderAll(art, placements);
    expect(Object.keys(files).sort()).toEqual([...FILES].sort());
    for (const [path, content] of Object.entries(files)) expect(read(path), path).toBe(content);
  });

  it("give every element id once per file", () => {
    for (const path of FILES) {
      const ids = [...parse(read(path)).querySelectorAll("[id]")].map((el) => el.id);
      const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
      expect(repeated, path).toEqual([]);
    }
  });

  it("parse, and contain no text, images, scripts or external references", () => {
    for (const path of FILES) {
      const text = read(path);
      const doc = parse(text);
      expect(doc.querySelector("parsererror"), path).toBeNull();
      expect(doc.querySelectorAll("text, tspan, textPath, foreignObject, image, script, style").length, path).toBe(0);
      const body = text.replace(' xmlns="http://www.w3.org/2000/svg"', "");
      expect(body, path).not.toMatch(/href="(?!#)|url\((?!#)|https?:|xlink/);
    }
  });

  it("keep the overview's layers in order, each a separate top-level group with the kit's ids", async () => {
    const { OVERVIEW_LAYERS } = await load();
    const root = parse(read("atlas-master.svg")).documentElement;
    const groups = [...root.children].filter((el) => el.tagName === "g").map((el) => el.id);
    expect(groups).toEqual(OVERVIEW_LAYERS);
    expect([...root.children].map((el) => el.tagName).filter((tag) => tag !== "g")).toEqual(["title", "defs"]);
    for (const id of TERRITORY_IDS) {
      for (const prefix of ["terrain", "relief", "boundary", "landmark"]) {
        expect(root.querySelector(`#${prefix}-${id}`), `${prefix}-${id}`).not.toBeNull();
      }
    }
    expect(root.getAttribute("viewBox")).toBe("0 0 360 310");
  });

  it("keep each territory map's viewBox, outline, layers and title, with the landmark inside its footprint", async () => {
    const { TERRITORY_LAYERS } = await load();
    const viewBoxes: Record<string, string> = {
      "breaker-ridge": "4 16 170 139",
      "signal-basin": "158 14 196 138",
      "deadlock-canyon": "6 113 178 125",
      "phantom-flats": "166 113 118 119",
      "the-forge": "6 203 278 103",
      "the-last-outpost": "229 125 125 181",
    };
    for (const t of manifest.territories) {
      const root = parse(read(`territories/${t.id}.svg`)).documentElement;
      expect(root.getAttribute("viewBox"), t.id).toBe(viewBoxes[t.id]);
      expect([...root.children].filter((el) => el.tagName === "g").map((el) => el.id), t.id).toEqual(TERRITORY_LAYERS);
      expect(root.querySelector("#terrain polygon")?.getAttribute("points"), t.id).toBe(t.polygon.map((p) => p.join(",")).join(" "));
      expect(root.querySelector("#terrain polygon")?.getAttribute("fill"), t.id).toBe(t.color);
      expect(root.querySelector(`clipPath polygon`)?.getAttribute("points"), t.id).toBe(t.polygon.map((p) => p.join(",")).join(" "));
      expectInsideFootprint(inkBounds(root.querySelector(":scope > g#landmark")!), t.landmarkFootprint, t.id);
      expect(root.querySelector("title")?.textContent, t.id).toBe(`${t.title}: ${t.landmark}`);
    }
  });

  it("keep the overview's landmarks inside their footprints", () => {
    const root = parse(read("atlas-master.svg")).documentElement;
    for (const t of manifest.territories) expectInsideFootprint(inkBounds(root.querySelector(`#landmark-${t.id}`)!), t.landmarkFootprint, `overview ${t.id}`);
  });

  it("fade each map's relief under exactly its destination markers", async () => {
    const { CALM_RADIUS } = await load();
    const placements = JSON.parse(readFileSync("src/content/atlas/placements.json", "utf8")) as { mapId: string; x: number; y: number }[];
    const viewBoxes: Record<string, number[]> = {
      "breaker-ridge": [4, 16, 170, 139],
      "signal-basin": [158, 14, 196, 138],
      "deadlock-canyon": [6, 113, 178, 125],
      "phantom-flats": [166, 113, 118, 119],
      "the-forge": [6, 203, 278, 103],
      "the-last-outpost": [229, 125, 125, 181],
    };
    for (const id of TERRITORY_IDS) {
      const root = parse(read(`territories/${id}.svg`)).documentElement;
      expect(root.querySelector(":scope > g#relief")?.getAttribute("mask"), id).toBe(`url(#calm-${id})`);
      const spots = [...root.querySelectorAll(`mask#calm-${id} circle`)].map((c) => [Number(c.getAttribute("cx")), Number(c.getAttribute("cy")), Number(c.getAttribute("r"))]);
      const [x, y, w, h] = viewBoxes[id];
      const expected = placements.filter((p) => p.mapId === id).map((p) => [x + p.x * w, y + p.y * h]);
      expect(spots.length, id).toBe(expected.length);
      expected.forEach(([ex, ey], index) => {
        expect(spots[index][0], `${id} spot ${index}`).toBeCloseTo(ex, 0);
        expect(spots[index][1], `${id} spot ${index}`).toBeCloseTo(ey, 0);
        expect(spots[index][2]).toBe(CALM_RADIUS);
      });
    }
  });

  it("only reference definitions, so any layer can be hidden without breaking another", () => {
    for (const path of FILES) {
      const doc = parse(read(path));
      const defined = new Set([...doc.querySelectorAll("defs [id], symbol[id]")].map((el) => el.id));
      // Elements in <defs> may refer to each other (a mask's spots use a gradient); that's still definitions only.
      const used = [...read(path).matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
      for (const id of used) expect(defined.has(id), `${path} uses #${id}`).toBe(true);
    }
  });

  it("leave the overlay layers empty for the atlas renderer", () => {
    for (const path of ["atlas-master.svg", ...TERRITORY_IDS.map((id) => `territories/${id}.svg`)]) {
      const root = parse(read(path)).documentElement;
      for (const layer of ["relationships", "routes", "destinations", "progress", "interaction"]) {
        expect(root.querySelector(`:scope > g#${layer}`)?.children.length, `${path} ${layer}`).toBe(0);
      }
    }
  });
});

describe("legibility (P5-02-12)", () => {
  const LIGHT = "#FFF7EA";
  const INK = "#11191F";
  const BACKGROUNDS = { "high-noon": "#F9E8D3", "midnight-watch": "#11191F" };

  it("draw boundaries and landmarks with a light line on a dark halo, at least 3:1 against every territory", () => {
    for (const t of manifest.territories) {
      expect(Math.max(contrast(LIGHT, t.color), contrast(INK, t.color)), t.id).toBeGreaterThanOrEqual(3);
    }
    const master = read("atlas-master.svg");
    expect(master).toContain(`stroke="${INK}"`);
    expect(master).toContain(`stroke="${LIGHT}"`);
  });

  it("keep the outer edge visible on both theme backgrounds", () => {
    for (const [theme, background] of Object.entries(BACKGROUNDS)) {
      expect(Math.max(contrast(LIGHT, background), contrast(INK, background)), theme).toBeGreaterThanOrEqual(3);
    }
  });

  it("give every territory its own relief texture, so neighbours stay apart in grayscale", () => {
    const doc = parse(read("atlas-master.svg"));
    const textures = TERRITORY_IDS.map((id) => {
      const relief = doc.querySelector(`#relief-${id}`);
      expect(relief?.children.length, id).toBeGreaterThan(0);
      // The drawing itself: path data and points, plus any pattern the relief fills with.
      const patterns = [...relief!.outerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => doc.getElementById(m[1])?.innerHTML ?? "");
      const shapes = [...relief!.querySelectorAll("path, polygon")].map((el) => el.getAttribute("d") ?? el.getAttribute("points"));
      return [...patterns, ...shapes].join("|");
    });
    expect(new Set(textures).size).toBe(TERRITORY_IDS.length);
  });
});

describe("symbols (P5-02-09)", () => {
  it("include a landmark icon per territory and the destination markers, each 24 by 24", () => {
    const doc = parse(read("symbols.svg"));
    const ids = [...doc.querySelectorAll("symbol")].map((el) => el.id);
    expect(ids).toEqual([
      ...TERRITORY_IDS.map((id) => `icon-${id}`),
      ...["mission", "lab", "completed", "in-progress", "selected"].map((marker) => `marker-${marker}`),
    ]);
    for (const id of TERRITORY_IDS) expect(ids).toContain(`icon-${id}`);
    for (const marker of ["mission", "lab", "completed", "in-progress", "selected"]) expect(ids).toContain(`marker-${marker}`);
    for (const symbol of doc.querySelectorAll("symbol")) {
      expect(symbol.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(symbol.getAttribute("stroke")).toBe("currentColor");
    }
  });
});

describe("payload (P5-02-11)", () => {
  it("keeps the atlas's art well under the 750 KB compressed budget", () => {
    const sizes = Object.fromEntries(FILES.map((path) => [path, gzipSync(read(path)).length]));
    const total = Object.values(sizes).reduce((sum, size) => sum + size, 0);
    // The freeze allows 750 KB for the whole initial payload. The art gets 40 KB of it,
    // so a regression shows up here long before it threatens the page budget. The
    // artist brief caps each territory map at 15 KB; the overview carries all six.
    expect(total).toBeLessThan(40_000);
    for (const id of TERRITORY_IDS) expect(sizes[`territories/${id}.svg`], id).toBeLessThan(15_000);
  });
});
