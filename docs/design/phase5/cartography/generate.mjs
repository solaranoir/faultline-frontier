// Atlas cartography build (7.5, #109).
//
// The art is authored: an illustrator delivered the overview, the six
// territory maps and the symbol sheet (cartography/art/, kept exactly as
// delivered; see art/DELIVERY.md and ../assets/SOURCES.md). This script
// turns those files into the shipped assets in ../assets/ with two
// mechanical changes:
//
//   1. On each territory map, it fades the relief texture under every
//      destination marker, reading the positions from
//      src/content/atlas/placements.json, so that the marker spots stay calm
//      even when destinations move or are added.
//   2. It drops the id from any repeated element id, keeping the first, so
//      that every id in a file is unique.
//
// Output is deterministic, and a unit test checks that the committed assets
// match it. Run with `npm run atlas:cartography`.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Layers in paint order. Overlay layers ship empty; the atlas renderer (#89) fills them. */
export const OVERVIEW_LAYERS = ["paper", "terrain", "relief", "boundaries", "landmarks", "trails", "relationships", "routes", "destinations", "progress", "interaction"];
export const TERRITORY_LAYERS = ["terrain", "relief", "boundary", "landmark", "trails", "relationships", "routes", "destinations", "progress", "interaction"];

/** The kit's territory map viewBoxes, unchanged. */
export const TERRITORY_VIEWBOX = {
  "breaker-ridge": [4, 16, 170, 139],
  "signal-basin": [158, 14, 196, 138],
  "deadlock-canyon": [6, 113, 178, 125],
  "phantom-flats": [166, 113, 118, 119],
  "the-forge": [6, 203, 278, 103],
  "the-last-outpost": [229, 125, 125, 181],
};

/** Radius of the faded spot under a marker, in map units (a marker is about 12 across). */
export const CALM_RADIUS = 9;

const n = (value) => String(Math.round(value * 10) / 10);

/** Removes the id attribute from every repeat of an id, keeping the first occurrence. */
export function dedupeIds(svg) {
  const seen = new Set();
  return svg.replace(/ id="([^"]+)"/g, (match, id) => {
    if (seen.has(id)) return "";
    seen.add(id);
    return match;
  });
}

/** Map-unit centres of the destinations on one territory map. */
export function markerPoints(placements, id) {
  const [x, y, w, h] = TERRITORY_VIEWBOX[id];
  return placements.filter((p) => p.mapId === id).map((p) => [x + p.x * w, y + p.y * h]);
}

/**
 * Adds a luminance mask to the relief layer: white everywhere, with a soft
 * dark spot under each marker, so the texture fades to about 15% there.
 */
export function addCalmSpots(svg, id, points) {
  if (points.length === 0) return svg;
  const [x, y, w, h] = TERRITORY_VIEWBOX[id];
  const spots = points.map(([cx, cy]) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${CALM_RADIUS}" fill="url(#calm-fade-${id})"/>`).join("");
  const defs =
    `<radialGradient id="calm-fade-${id}"><stop offset=".5" stop-color="#262626"/><stop offset="1" stop-color="#FFFFFF"/></radialGradient>` +
    `<mask id="calm-${id}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#FFFFFF"/>${spots}</mask>`;
  if (!svg.includes("</defs>")) throw new Error(`${id}: no <defs> to add the calm mask to`);
  const relief = /<g id="relief"([^>]*)>/;
  if (!relief.test(svg)) throw new Error(`${id}: no relief layer`);
  return svg.replace("</defs>", `${defs}</defs>`).replace(relief, `<g id="relief"$1 mask="url(#calm-${id})">`);
}

/**
 * Every shipped file, by path relative to docs/design/phase5/assets.
 * `art` maps the same paths to the delivered SVG text.
 */
export function renderAll(art, placements) {
  const files = {
    "atlas-master.svg": dedupeIds(art["atlas-master.svg"]),
    "symbols.svg": dedupeIds(art["symbols.svg"]),
  };
  for (const id of Object.keys(TERRITORY_VIEWBOX)) {
    const path = `territories/${id}.svg`;
    files[path] = addCalmSpots(dedupeIds(art[path]), id, markerPoints(placements, id));
  }
  return files;
}

const here = dirname(fileURLToPath(import.meta.url));
export const ART_DIR = join(here, "art");
export const ASSETS_DIR = join(here, "..", "assets");
export const PLACEMENTS_FILE = join(here, "..", "..", "..", "..", "src", "content", "atlas", "placements.json");

/** Reads the delivered art and the placements from disk. */
export function readSources() {
  const paths = ["atlas-master.svg", "symbols.svg", ...Object.keys(TERRITORY_VIEWBOX).map((id) => `territories/${id}.svg`)];
  const art = Object.fromEntries(paths.map((path) => [path, readFileSync(join(ART_DIR, path), "utf8")]));
  const placements = JSON.parse(readFileSync(PLACEMENTS_FILE, "utf8"));
  return { art, placements };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { art, placements } = readSources();
  for (const [path, content] of Object.entries(renderAll(art, placements))) {
    writeFileSync(join(ASSETS_DIR, path), content);
    console.log(`wrote ${path} (${content.length} bytes)`);
  }
}
