import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import manifest from "../../../docs/design/phase5/assets/cartography-manifest.json";
import { TERRITORY_IDS } from "./territories";

/** Expedition Cartography (7.5, #109): the canonical manifest and the generated SVGs. */

const ASSETS = "docs/design/phase5/assets";
const GENERATOR = join(process.cwd(), "docs/design/phase5/cartography/generate.mjs");

type Generator = {
  renderAll: (m: unknown) => Record<string, string>;
  OVERVIEW_LAYERS: string[];
  TERRITORY_LAYERS: string[];
  LANDMARK_PATHS: Record<string, string>;
  SYMBOLS: Record<string, string>;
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

describe("generated SVGs", () => {
  it("match the generator's output byte for byte (run npm run atlas:cartography)", async () => {
    const { renderAll } = await load();
    const files = renderAll(manifest);
    expect(Object.keys(files).sort()).toEqual([...FILES].sort());
    for (const [path, content] of Object.entries(files)) expect(read(path), path).toBe(content);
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

  it("keep each territory map's viewBox, outline, landmark and layers", async () => {
    const { TERRITORY_LAYERS, LANDMARK_PATHS } = await load();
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
      const landmark = [...root.querySelectorAll("#landmark path")].map((el) => el.getAttribute("d"));
      expect(landmark, t.id).toEqual([LANDMARK_PATHS[t.id], LANDMARK_PATHS[t.id]]);
      expect(root.querySelector("title")?.textContent, t.id).toBe(`${t.title}: ${t.landmark}`);
    }
  });

  it("only reference definitions, so any layer can be hidden without breaking another", () => {
    for (const path of FILES) {
      const doc = parse(read(path));
      const defined = new Set([...doc.querySelectorAll("defs [id], symbol[id]")].map((el) => el.id));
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
    const master = parse(read("atlas-master.svg"));
    const textures = TERRITORY_IDS.map((id) => {
      const relief = master.querySelector(`#relief-${id}`);
      expect(relief?.children.length, id).toBeGreaterThan(0);
      return [...relief!.querySelectorAll("path")].map((el) => `${el.getAttribute("stroke")}|${el.getAttribute("fill")}|${el.getAttribute("stroke-width")}|${el.getAttribute("opacity")}`).join(";");
    });
    expect(new Set(textures).size).toBe(TERRITORY_IDS.length);
  });
});

describe("symbols (P5-02-09)", () => {
  it("include a landmark icon per territory and the destination markers, each 24 by 24", async () => {
    const { SYMBOLS } = await load();
    const doc = parse(read("symbols.svg"));
    const ids = [...doc.querySelectorAll("symbol")].map((el) => el.id);
    expect(ids).toEqual(Object.keys(SYMBOLS));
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
    // so a regression shows up here long before it threatens the page budget.
    expect(total).toBeLessThan(40_000);
    for (const [path, size] of Object.entries(sizes)) expect(size, path).toBeLessThan(15_000);
  });
});
