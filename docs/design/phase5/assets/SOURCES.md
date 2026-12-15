# Atlas assets: sources and licences

Recorded for #109 (7.5 Expedition Cartography). Every asset here is original work for Faultline Frontier, under the same terms as the rest of this repository. None contains third-party artwork, fonts, photographs or traced material.

| File | Source | How it's made |
|---|---|---|
| `cartography-manifest.json` | 7.5 kit, unchanged | Canonical: territory ids, titles, regions, landmarks, colours, anchors and outlines. Locked by `src/content/atlas/cartography.test.ts`. |
| `atlas-master.svg` | Generated from the manifest by `../cartography/generate.mjs` | The kit's schematic, refined: same outlines, anchors and landmark strokes, plus relief texture, a legibility halo, decorative trails and empty overlay layers. The kit's text labels were removed; labels are live HTML. |
| `territories/*.svg` (6) | Generated, as above | One map per territory. The kit's viewBox and outline are kept, so placements in `src/content/atlas/placements.ts` still line up. |
| `symbols.svg` | Generated, as above | Landmark icons (`icon-<territory>`) and destination markers (`marker-*`), 24 by 24, drawn in `currentColor`. |
| `../references/*` | 7.5 kit, unchanged | Concept boards and the specimen page, for reference only. They aren't shipped, and their visual details aren't requirements. |

To change the art, edit `generate.mjs` and run `npm run atlas:cartography`. The unit test fails if a committed SVG doesn't match the generator's output, so the files can't be hand-edited out of step with it.

## Layers

The overview's top-level groups, in paint order: `paper`, `terrain`, `relief`, `boundaries`, `landmarks`, `trails`, `relationships`, `routes`, `destinations`, `progress` and `interaction`. Each territory map has the same set without `paper`, with `boundary` and `landmark` in the singular, as in the kit.

The last five layers ship empty for the atlas renderer (#89) to fill. The other layers refer only to `<defs>`, so hiding any one of them leaves the rest intact.

## Legibility

- **Lines:** boundaries, landmarks and trails are drawn as a light line (`#FFF7EA`) over a dark halo (`#11191F`). One of the two is at least 3:1 against every territory colour and against both theme backgrounds.
- **Grayscale:** Breaker Ridge, Signal Basin and The Forge have similar luminance, so each territory also has its own relief pattern:
  - Breaker Ridge: peaks;
  - Signal Basin: contour rings;
  - Deadlock Canyon: strata;
  - Phantom Flats: dunes and stipple;
  - The Forge: diagonal hatch;
  - The Last Outpost: stars and survey rings.

## Payload

About 25 KB gzipped for all eight files, against the freeze's 750 KB for the atlas's whole initial payload. The unit test caps the art at 40 KB in total and 15 KB per file.
