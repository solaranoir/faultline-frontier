# Artist brief: Frontier Atlas terrain and landmarks

A self-contained brief for an illustrator or illustration agent outside the project. Hand over this file with the package listed under "What you receive". Everything needed is in this brief and those files; there's no need to read the application's code.

---

## Prompt

You are illustrating the **Frontier Atlas** of *Faultline Frontier*, a learning site for reliability engineering told as a western frontier. The atlas is a map of six territories. Each territory groups the lessons on one family of failures, and the site draws clickable markers for missions and labs on top of your art.

Your job is to make the six territory maps and the overview look like a finished, hand-made **mid-century expedition survey map** without breaking the technical contract below. The maps are SVG, with layers the site shows, hides and draws over. Today's art is a clean schematic. Take it towards the mood of `references/atlas-board.png`, with richer ground, shading and landmarks, while staying a flat, engraved, print-like vector style rather than a painting.

Work on **Breaker Ridge first** and deliver it alone for review, starting from `artist-sample-breaker-ridge.svg`. Do the other five only once Breaker Ridge is approved.

### Style
- **Era and medium:** 1950s government survey and expedition maps, with a light space-western touch, drawn as technical illustration. Think engraved hatching, stipple, contour lines, limited flat colour, crisp line work and a slight print texture made from vector marks. Avoid gradients that look digital.
- **Palette:** each territory keeps its base colour (table below) as its dominant colour. You may add tints and shades of it, plus the shared neutrals: paper `#F9E8D3`, light line `#FFF7EA` and ink `#11191F`. Introduce no other hues.
- **Lines:** boundaries, landmarks and trails use a light line (`#FFF7EA`) over a darker halo (`#11191F` at about 45% opacity). The map sits on both a light page (`#F9E8D3`) and a dark page (`#11191F`), and must read on both.
- **Grayscale:** Breaker Ridge, Signal Basin and The Forge are close in brightness. Keep each territory's texture distinct (see the motifs below), so that the territories stay distinguishable without colour.
- **Calm around markers:** the site draws circular markers, about 12 map units across, at the destination points. Keep the ground under them low in contrast, with no strong lines or busy texture. The sample shows these spots as magenta circles. They're indicative and may move a few units.

### Territories

| Territory | Base colour | Landmark | Motif for ground and relief | Map viewBox | Landmark footprint (x1 y1 x2 y2) |
|---|---|---|---|---|---|
| Breaker Ridge (NW) | `#C65332` | Storm Relay Station: a lattice transmission tower on jagged peaks | Peaks, ridgelines, storm-cut rock | `4 16 170 139` | `14 49 94 87` |
| Signal Basin (NE) | `#278C8C` | Great Antenna Array: dish antennas in a basin | Concentric contours, valley floor, signal rings | `158 14 196 138` | `206 45 254 101` |
| Deadlock Canyon (W-central) | `#B58A55` | Junction Crossing: two rail lines meeting at a canyon | Layered strata, switchbacks, canyon walls | `6 113 178 125` | `14 159 90 196` |
| Phantom Flats (central-east) | `#E9A33C` | The Archive Vault: low ledger buildings on open flats | Dunes, salt flats, stipple, mirage lines | `166 113 118 119` | `181 141 233 172` |
| The Forge (SW) | `#705944` | Frontier Engineering Works: workshops and chimneys | Engraved diagonal hatch, slag, rail spurs | `6 203 278 103` | `48 233 112 284` |
| The Last Outpost (SE) | `#1C2B34` | Meridian Observatory: a domed observatory at night | Night sky stars, survey rings, low hills | `229 125 125 181` | `294 167 336 221` |

Coordinates are in the overview's units (`0 0 360 310`). Each territory map uses the same coordinate space, cropped by its viewBox. The footprints come from `cartography-manifest.json` (`landmarkFootprint`). They are deliberately small, at most a quarter of the territory, and placed so the site's markers can sit clear of the landmark.

### Hard constraints (the site breaks if any of these change)
1. **Geometry is fixed.** Keep each map's `viewBox`, the territory outline polygon (the same points as in `cartography-manifest.json`) and its `clipPath`. Nothing visible may fall outside the outline.
2. **Layers are fixed.** Each territory map's top-level children, in this order, are exactly: `title`, `defs`, then the groups `terrain`, `relief`, `boundary`, `landmark`, `trails`, `relationships`, `routes`, `destinations`, `progress` and `interaction`.
   - You draw in `terrain`, `relief`, `boundary`, `landmark` and `trails`.
   - The last five ship **empty**.
   - The overview (`atlas-master.svg`) has the same layers, with `paper` first and plural `boundaries` and `landmarks`. Its sub-groups keep their ids: `terrain-<territory>`, `relief-<territory>`, `boundary-<territory>` and `landmark-<territory>`.
3. **Landmarks stay in their footprint.** Redraw each landmark as richly as you like, but keep every mark of it inside its footprint box above. Markers are placed clear of these boxes, so a landmark that spills out ends up under a marker. Today's art scales the kit's landmark line drawing into the box with a `transform`; you may replace that group's contents entirely.
4. **No text in the art.** No `<text>`, lettering or numerals drawn as shapes, and no compass-rose letters. The site sets all labels as live HTML.
5. **Plain SVG only.** No raster images (`<image>`, base64 PNG or JPEG), no `<style>`, scripts, filters, external fonts or links. Every `url(#…)` must point into `<defs>`. Keep the `<title>` as given.
6. **Size.** Each territory map is at most 15 KB gzipped, and all eight files together are under 40 KB gzipped. Prefer repeated paths, `<pattern>` and `<use>` to thousands of unique nodes, and round coordinates to one decimal place.
7. **Originality.** All work must be your own original drawing, licensed to the project with no restrictions. Don't trace or copy maps, photos or other artists' work, and don't imitate a named living artist's style. Record any reference you used for mood in your delivery note.

### Optional: icons
`symbols.svg` holds a 24-by-24 icon per territory (`icon-<territory>`) and the map markers (`marker-*`). If you redraw icons:
- keep the ids and the `0 0 24 24` viewBox;
- draw with strokes in `currentColor` (no fills except small accents in `currentColor`);
- keep each one recognisable at 20 pixels.

### Delivery
- Deliver one SVG per territory and `atlas-master.svg` with the same names as you received them, plus a short note covering:
  - what changed;
  - your colour additions;
  - your file sizes gzipped;
  - the references you used for mood;
  - confirmation that the work is original and licensed to the project.
- **Remove the `guides` layer** from the sample before delivery.
- Check each file against "Self-check" below before sending it.

### Self-check
- [ ] The file opens in a browser, and the outline matches the original exactly.
- [ ] The top-level groups are exactly as listed, in order, and the last five are empty.
- [ ] There is no text, raster or style element, and no external reference.
- [ ] The landmark is inside its footprint, and the marker spots are calm.
- [ ] It reads on `#F9E8D3` and on `#11191F`, and stays distinct from its neighbours in grayscale.
- [ ] Each file is 15 KB or less gzipped, and all eight together are under 40 KB.

---

## What you receive
- `artist-brief.md`: this file.
- `artist-sample-breaker-ridge.svg`: the current Breaker Ridge map, annotated with comments, plus a `guides` layer that marks the marker spots (magenta) and the landmark footprint (cyan). Start here.
- `cartography-manifest.json`: the canonical outlines, anchors, colours and landmarks.
- `atlas-master.svg`, `territories/*.svg` and `symbols.svg`: the current art, as a starting point.
- `references/atlas-board.png`: mood only. Its labels, progress and layout are illustrative, not requirements.

## For the project (not part of the prompt)
- **How delivered art is brought in:** delivered files go into `docs/design/phase5/cartography/art/` exactly as received. `npm run atlas:cartography` builds the shipped assets from them: it drops repeated ids and fades the relief under each marker, using `src/content/atlas/placements.json`. The tests then check the layer ids, outlines, viewBoxes, the landmark footprints, the absence of text and the size budget. Revision 3 was brought in this way (see `../assets/SOURCES.md`).
- **Review in two steps:** Breaker Ridge alone first, then the other five.
- **Markers and landmarks (#354, decided (a)):** the landmark footprints shrank to at most a quarter of each territory, and the destinations moved clear of them. `validatePlacements` now rejects a destination within 6 units of its landmark's footprint.
