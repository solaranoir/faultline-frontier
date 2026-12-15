// Expedition Cartography generator (7.5, #109).
//
// Builds the atlas overview, the six territory maps and the symbol sheet
// from the canonical cartography manifest. Output is deterministic: the
// same manifest always gives byte-identical files, and a unit test checks
// that the committed SVGs match. Run with `npm run atlas:cartography`.
//
// The kit's schematics are the foundation: territory outlines, anchors,
// viewBoxes and landmark strokes are kept exactly; this adds relief texture,
// a legibility halo, decorative trails and empty overlay layers. No text is
// drawn into the art; labels are live HTML.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PAPER = "#F9E8D3";
const LIGHT = "#FFF7EA";
const INK = "#11191F";

/** Layers in paint order. Overlay layers start empty; the atlas renderer (#89) fills them. */
export const OVERVIEW_LAYERS = ["paper", "terrain", "relief", "boundaries", "landmarks", "trails", "relationships", "routes", "destinations", "progress", "interaction"];
export const TERRITORY_LAYERS = ["terrain", "relief", "boundary", "landmark", "trails", "relationships", "routes", "destinations", "progress", "interaction"];

/** The kit's landmark strokes, unchanged (atlas-master.svg). */
export const LANDMARK_PATHS = {
  "breaker-ridge": "M20 83L43 47 60 70 82 36 111 79 131 59 150 89 M27 92L43 65 60 84 82 53 111 91",
  "signal-basin": "M230 73V108 M219 108H241 M219 70Q230 87 241 70 M212 64Q230 94 248 64",
  "deadlock-canyon": "M24 170Q52 142 79 178T139 178 M24 183Q52 155 79 191T139 191",
  "phantom-flats": "M208 164H238V183H208Z M215 157H231V164 M244 163H259V183H244Z",
  "the-forge": "M78 245H130V265H78Z M87 232V245 M102 238V245 M118 226V245",
  "the-last-outpost": "M300 199H330V215H300Z M300 199Q315 176 330 199 M315 180V173",
};

/** The kit's territory map viewBoxes, unchanged (assets/territories/*.svg). */
export const TERRITORY_VIEWBOX = {
  "breaker-ridge": [4, 16, 170, 139],
  "signal-basin": [158, 14, 196, 138],
  "deadlock-canyon": [6, 113, 178, 125],
  "phantom-flats": [166, 113, 118, 119],
  "the-forge": [6, 203, 278, 103],
  "the-last-outpost": [229, 125, 125, 181],
};

/** Shared borders, for the decorative trails between territory anchors. */
const NEIGHBOURS = [
  ["breaker-ridge", "signal-basin"],
  ["breaker-ridge", "deadlock-canyon"],
  ["signal-basin", "phantom-flats"],
  ["signal-basin", "the-last-outpost"],
  ["deadlock-canyon", "phantom-flats"],
  ["deadlock-canyon", "the-forge"],
  ["phantom-flats", "the-forge"],
  ["phantom-flats", "the-last-outpost"],
  ["the-forge", "the-last-outpost"],
];

const n = (value) => {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(text) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function inside([x, y], polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
  }
  return result;
}

function edgeDistance([x, y], polygon) {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
  }
  return best;
}

function bounds(polygon) {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** Jittered grid points inside a polygon, clear of its edge and of the landmark's box. */
function scatter(territory, spacing, margin, rand, avoid) {
  const { minX, maxX, minY, maxY } = bounds(territory.polygon);
  const points = [];
  for (let y = minY + spacing / 2; y < maxY; y += spacing) {
    for (let x = minX + spacing / 2; x < maxX; x += spacing) {
      const point = [x + (rand() - 0.5) * spacing * 0.7, y + (rand() - 0.5) * spacing * 0.7];
      if (!inside(point, territory.polygon) || edgeDistance(point, territory.polygon) < margin) continue;
      if (avoid && point[0] > avoid.minX && point[0] < avoid.maxX && point[1] > avoid.minY && point[1] < avoid.maxY) continue;
      points.push(point);
    }
  }
  return points;
}

/** Bounding box of a kit landmark path as drawn (absolute M, L, H, V, Q, T and Z only), padded. */
function naturalBox(id) {
  const tokens = LANDMARK_PATHS[id].match(/[MLHVQTZ]|-?\d+(?:\.\d+)?/g);
  const xs = [];
  const ys = [];
  let command = "M";
  let x = 0;
  let y = 0;
  for (let i = 0; i < tokens.length; ) {
    if (/[A-Z]/.test(tokens[i])) {
      command = tokens[i++];
      if (command === "Z") continue;
    }
    const take = () => Number(tokens[i++]);
    if (command === "H") x = take();
    else if (command === "V") y = take();
    else if (command === "Q") {
      xs.push(take());
      ys.push(take());
      x = take();
      y = take();
    } else {
      x = take();
      y = take();
    }
    xs.push(x);
    ys.push(y);
  }
  const pad = 6;
  return { minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad, minY: Math.min(...ys) - pad, maxY: Math.max(...ys) + pad };
}

/** The area the landmark is drawn into, from the manifest (#354). Relief, trails and destinations keep clear of it. */
function landmarkBox(territory) {
  const [minX, minY, maxX, maxY] = territory.landmarkFootprint;
  return { minX, minY, maxX, maxY };
}

/** Scale and offset that fit the kit's landmark drawing, centred, into its footprint. Never enlarges. */
function landmarkFit(territory) {
  const from = naturalBox(territory.id);
  const to = landmarkBox(territory);
  const scale = Math.min((to.maxX - to.minX) / (from.maxX - from.minX), (to.maxY - to.minY) / (from.maxY - from.minY), 1);
  const dx = (to.minX + to.maxX) / 2 - ((from.minX + from.maxX) / 2) * scale;
  const dy = (to.minY + to.maxY) / 2 - ((from.minY + from.maxY) / 2) * scale;
  return { scale: Math.round(scale * 1000) / 1000, dx, dy };
}

function landmark(territory) {
  const { scale, dx, dy } = landmarkFit(territory);
  if (scale === 1 && Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return haloed(LANDMARK_PATHS[territory.id], 1.4);
  return `<g transform="translate(${n(dx)} ${n(dy)}) scale(${scale})">${haloed(LANDMARK_PATHS[territory.id], 1.4, "", 1 / scale)}</g>`;
}

/** Each territory's relief texture: a distinct pattern, so territories stay apart in grayscale. */
const RELIEF = {
  // Mountain peaks with a shaded flank.
  "breaker-ridge"(territory, rand, avoid) {
    const peaks = scatter(territory, 12, 6, rand, avoid);
    const shade = peaks.map(([x, y]) => {
      const w = 3.5 + rand() * 2;
      const h = 4 + rand() * 3;
      return `M${n(x)} ${n(y - h)}L${n(x + w)} ${n(y)}H${n(x)}Z`;
    });
    const lines = peaks.map(([x, y], i) => {
      const w = 3.5 + ((i * 7) % 5) * 0.4;
      const h = 4 + ((i * 3) % 4) * 0.7;
      return `M${n(x - w)} ${n(y)}L${n(x)} ${n(y - h)}L${n(x + w)} ${n(y)}`;
    });
    return `<path d="${shade.join("")}" fill="${INK}" opacity=".22"/><path d="${lines.join("")}" fill="none" stroke="${LIGHT}" stroke-width=".7" stroke-linejoin="round" opacity=".55"/>`;
  },
  // Contour rings around the basin floor.
  "signal-basin"(territory, rand) {
    const cx = territory.anchor.x * 360 - 8;
    const cy = territory.anchor.y * 310 - 12;
    const rings = [];
    for (let r = 9; r < 110; r += 7) {
      const wobble = Array.from({ length: 6 }, () => rand() * Math.PI * 2);
      const points = [];
      for (let step = 0; step <= 48; step++) {
        const a = (step / 48) * Math.PI * 2;
        const k = 1 + 0.08 * Math.sin(3 * a + wobble[0]) + 0.05 * Math.sin(5 * a + wobble[1]);
        points.push(`${n(cx + Math.cos(a) * r * 1.5 * k)} ${n(cy + Math.sin(a) * r * 0.8 * k)}`);
      }
      rings.push(`M${points.join("L")}`);
    }
    return `<path d="${rings.join("")}" fill="none" stroke="${LIGHT}" stroke-width=".6" opacity=".35"/>`;
  },
  // Wavy canyon strata.
  "deadlock-canyon"(territory, rand) {
    const { minX, maxX, minY, maxY } = bounds(territory.polygon);
    const lines = [];
    for (let y = minY + 4; y < maxY; y += 6) {
      const phase = rand() * Math.PI * 2;
      const points = [];
      for (let x = minX; x <= maxX; x += 6) points.push(`${n(x)} ${n(y + 2.2 * Math.sin(x / 11 + phase))}`);
      lines.push(`M${points.join("L")}`);
    }
    return `<path d="${lines.join("")}" fill="none" stroke="${INK}" stroke-width=".6" opacity=".28"/>`;
  },
  // Dune dashes and stipple on open flats.
  "phantom-flats"(territory, rand, avoid) {
    const dunes = scatter(territory, 10, 5, rand, avoid).map(([x, y]) => {
      const w = 3 + rand() * 2;
      return `M${n(x - w)} ${n(y)}Q${n(x)} ${n(y - 2.5)} ${n(x + w)} ${n(y)}`;
    });
    const dots = scatter(territory, 5, 3, rand, avoid).map(([x, y]) => `M${n(x)} ${n(y)}h.01`);
    return `<path d="${dunes.join("")}" fill="none" stroke="${INK}" stroke-width=".7" opacity=".3"/><path d="${dots.join("")}" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity=".18"/>`;
  },
  // Diagonal engraving hatch.
  "the-forge"(territory) {
    const { minX, maxX, minY, maxY } = bounds(territory.polygon);
    const lines = [];
    for (let x = minX - (maxY - minY); x < maxX; x += 5) lines.push(`M${n(x)} ${n(maxY)}L${n(x + (maxY - minY))} ${n(minY)}`);
    return `<path d="${lines.join("")}" fill="none" stroke="${LIGHT}" stroke-width=".5" opacity=".2"/>`;
  },
  // Night sky: stars and a few survey rings.
  "the-last-outpost"(territory, rand, avoid) {
    const stars = scatter(territory, 7, 3, rand, avoid).map(([x, y]) => `M${n(x)} ${n(y)}h.01`);
    const rings = scatter(territory, 40, 10, rand, avoid)
      .slice(0, 3)
      .map(([x, y]) => {
        const r = 4 + rand() * 3;
        return `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
      });
    return `<path d="${stars.join("")}" stroke="${PAPER}" stroke-width="1" stroke-linecap="round" opacity=".55"/><path d="${rings.join("")}" fill="none" stroke="${PAPER}" stroke-width=".5" opacity=".3"/>`;
  },
};

const points = (polygon) => polygon.map(([x, y]) => `${x},${y}`).join(" ");
const anchorPoint = (territory) => [territory.anchor.x * 360, territory.anchor.y * 310];

function relief(territory) {
  const rand = random(seedOf(territory.id));
  const body = RELIEF[territory.id](territory, rand, landmarkBox(territory));
  return `<g id="relief-${territory.id}" clip-path="url(#clip-${territory.id})">${body}</g>`;
}

/**
 * Two-stroke line: a dark halo under a light line, legible on light and dark
 * ground. `unit` compensates for a scale transform on the parent, so widths
 * stay the same in map units.
 */
function haloed(d, width, extra = "", unit = 1) {
  const w = (value) => Math.round(value * unit * 100) / 100;
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w(width + 1.6)}" stroke-linecap="round" stroke-linejoin="round" opacity=".45"${extra}/><path d="${d}" fill="none" stroke="${LIGHT}" stroke-width="${w(width)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
}

function trailBetween(a, b, rand) {
  const [ax, ay] = anchorPoint(a);
  const [bx, by] = anchorPoint(b);
  const len = Math.hypot(bx - ax, by - ay);
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  const bend = (0.12 + rand() * 0.1) * len * (rand() < 0.5 ? -1 : 1);
  const c1 = [ax + (bx - ax) / 3 + nx * bend, ay + (by - ay) / 3 + ny * bend];
  const c2 = [ax + ((bx - ax) * 2) / 3 - nx * bend, ay + ((by - ay) * 2) / 3 - ny * bend];
  return `M${n(ax)} ${n(ay)}C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(bx)} ${n(by)}`;
}

/** Vertical extent of a polygon at one x, or null. */
function spanAt(x, polygon) {
  const ys = [];
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    if ((x1 <= x && x < x2) || (x2 <= x && x < x1)) ys.push(y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
  }
  return ys.length >= 2 ? [Math.min(...ys), Math.max(...ys)] : null;
}

/** Smooth path through points (Catmull-Rom as cubic Béziers). */
function smooth(stops) {
  let d = `M${n(stops[0][0])} ${n(stops[0][1])}`;
  for (let i = 0; i < stops.length - 1; i++) {
    const [x0, y0] = stops[Math.max(0, i - 1)];
    const [x1, y1] = stops[i];
    const [x2, y2] = stops[i + 1];
    const [x3, y3] = stops[Math.min(stops.length - 1, i + 2)];
    d += `C${n(x1 + (x2 - x0) / 6)} ${n(y1 + (y2 - y0) / 6)} ${n(x2 - (x3 - x1) / 6)} ${n(y2 - (y3 - y1) / 6)} ${n(x2)} ${n(y2)}`;
  }
  return d;
}

/**
 * A decorative trail across one territory, west to east: it follows the
 * territory's midline with a gentle swing and steps around the landmark.
 */
function territoryTrail(territory) {
  const rand = random(seedOf(`trail-${territory.id}`));
  const b = bounds(territory.polygon);
  // A tall territory gets a north-south trail: work in swapped axes, then swap back.
  const tall = b.maxY - b.minY > b.maxX - b.minX;
  const swap = ([x, y]) => (tall ? [y, x] : [x, y]);
  const polygon = territory.polygon.map(swap);
  const raw = landmarkBox(territory);
  const box = tall ? { minX: raw.minY, maxX: raw.maxY, minY: raw.minX, maxY: raw.maxX } : raw;
  const { minX, maxX } = bounds(polygon);
  const phase = rand() * Math.PI * 2;
  const stops = [];
  for (let x = minX + 10; x <= maxX - 10; x += 14) {
    const span = spanAt(x, polygon);
    if (!span || span[1] - span[0] < 24) continue;
    const [top, bottom] = span;
    let y = (top + bottom) / 2 + Math.sin(x / 23 + phase) * (bottom - top) * 0.18;
    if (x > box.minX && x < box.maxX && y > box.minY - 4 && y < box.maxY + 4) {
      y = box.maxY + 6 < bottom - 8 ? box.maxY + 6 : box.minY - 6;
    }
    const point = [x, y];
    if (inside(point, polygon) && edgeDistance(point, polygon) >= 7) stops.push(swap(point));
  }
  return stops.length >= 2 ? smooth(stops) : "";
}

const defsFor = (list) =>
  `<defs>${list.map((t) => `<clipPath id="clip-${t.id}"><polygon points="${points(t.polygon)}"/></clipPath>`).join("")}</defs>`;

export function renderOverview(manifest) {
  const [x, y, w, h] = manifest.viewBox;
  const list = manifest.territories;
  const rand = random(seedOf("overview-trails"));
  const layers = {
    paper: `<rect width="${w}" height="${h}" fill="${PAPER}"/>`,
    terrain: list.map((t) => `<polygon id="terrain-${t.id}" points="${points(t.polygon)}" fill="${t.color}"/>`).join(""),
    relief: list.map(relief).join(""),
    boundaries: list
      .map((t) => `<g id="boundary-${t.id}">${haloed(`M${points(t.polygon).replaceAll(" ", "L")}Z`, 1.2)}</g>`)
      .join(""),
    landmarks: list.map((t) => `<g id="landmark-${t.id}">${landmark(t)}</g>`).join(""),
    trails: NEIGHBOURS.map(([a, b]) => {
      const from = list.find((t) => t.id === a);
      const to = list.find((t) => t.id === b);
      return `<g id="trail-${a}--${b}">${haloed(trailBetween(from, to, rand), 0.8, ' stroke-dasharray="3 2.5"')}</g>`;
    }).join(""),
  };
  const body = OVERVIEW_LAYERS.map((id) => `<g id="${id}">${layers[id] ?? ""}</g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" role="img" aria-labelledby="title"><title id="title">Frontier Atlas: six territories</title>${defsFor(list)}${body}</svg>\n`;
}

export function renderTerritory(manifest, id) {
  const t = manifest.territories.find((entry) => entry.id === id);
  const [x, y, w, h] = TERRITORY_VIEWBOX[id];
  const trail = territoryTrail(t);
  const layers = {
    terrain: `<polygon points="${points(t.polygon)}" fill="${t.color}"/>`,
    relief: relief(t),
    boundary: haloed(`M${points(t.polygon).replaceAll(" ", "L")}Z`, 1.2),
    landmark: landmark(t),
    trails: trail ? haloed(trail, 0.8, ' stroke-dasharray="3 2.5"') : "",
  };
  const body = TERRITORY_LAYERS.map((layer) => `<g id="${layer}">${layers[layer] ?? ""}</g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" role="img" aria-labelledby="title"><title id="title">${t.title}: ${t.landmark}</title>${defsFor([t])}${body}</svg>\n`;
}

/**
 * Landmark icons (24 by 24, currentColor) for lists, the directory and the
 * inspector, and destination markers for the map. No text.
 */
export const SYMBOLS = {
  "icon-breaker-ridge": `<path d="M2 20L9 7l4 6 3-4 6 11z"/><path d="M9 7l2 6M16 9l-1 5"/>`,
  "icon-signal-basin": `<path d="M12 10v12M8 22h8M9 22l3-12 3 12"/><path d="M8.5 7.5a5 5 0 0 1 7 0M6 5a8.5 8.5 0 0 1 12 0"/><circle cx="12" cy="10" r="1.2"/>`,
  "icon-deadlock-canyon": `<path d="M5 5l14 14M19 5L5 19"/><path d="M3 9V3h6M21 15v6h-6"/>`,
  "icon-phantom-flats": `<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>`,
  "icon-the-forge": `<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>`,
  "icon-the-last-outpost": `<path d="M4 20h16M6 20v-5a6 6 0 0 1 12 0v5"/><path d="M12 9V4M10 4h4"/>`,
  "marker-mission": `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>`,
  "marker-lab": `<path d="M12 3l9 9-9 9-9-9z"/><path d="M9 12h6"/>`,
  "marker-completed": `<circle cx="12" cy="12" r="8"/><path d="M8 12.5l3 3 5-6"/>`,
  "marker-in-progress": `<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>`,
  "marker-selected": `<circle cx="12" cy="12" r="10" stroke-dasharray="3 2.2"/><circle cx="12" cy="12" r="6"/>`,
};

export function renderSymbols() {
  const symbols = Object.entries(SYMBOLS)
    .map(([id, body]) => `<symbol id="${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg">${symbols}</svg>\n`;
}

/** Every generated file, by path relative to docs/design/phase5/assets. */
export function renderAll(manifest) {
  const files = { "atlas-master.svg": renderOverview(manifest), "symbols.svg": renderSymbols() };
  for (const t of manifest.territories) files[`territories/${t.id}.svg`] = renderTerritory(manifest, t.id);
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const assets = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
  const manifest = JSON.parse(readFileSync(join(assets, "cartography-manifest.json"), "utf8"));
  for (const [path, content] of Object.entries(renderAll(manifest))) {
    writeFileSync(join(assets, path), content);
    console.log(`wrote ${path} (${content.length} bytes)`);
  }
}
