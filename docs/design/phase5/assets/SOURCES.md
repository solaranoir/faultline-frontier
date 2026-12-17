# Atlas assets: sources and licences

Recorded for #109 (7.5 Expedition Cartography). None of these files contains third-party artwork, fonts, photographs or traced material.

| File | Source | How it's made |
|---|---|---|
| `cartography-manifest.json` | 7.5 kit, plus landmark footprints (#354) | Canonical: territory ids, titles, regions, landmarks, colours, anchors, outlines and `landmarkFootprint`. Locked by `src/content/atlas/cartography.test.ts`. |
| `atlas-master.svg` | Commissioned illustration, revision 3 (`../cartography/art/`) | Delivered art, built by `../cartography/generate.mjs`. The only change is that one repeated element id is dropped. |
| `territories/*.svg` (6) | Commissioned illustration, revision 3 | Delivered art, built as above. The build also adds a mask that fades the relief under each destination marker, from `src/content/atlas/placements.json`. |
| `symbols.svg` | Drawn for the project in #109; carried unchanged through the delivery | Landmark icons (`icon-<territory>`) and destination markers (`marker-*`), 24 by 24, in `currentColor`. |
| `../references/*` | 7.5 kit, unchanged | Concept boards and the specimen page, for reference only. They aren't shipped, and their visual details aren't requirements. |

## The commissioned art

An outside illustrator drew it from [`../cartography/artist-brief.md`](../cartography/artist-brief.md), in three rounds:
1. a Breaker Ridge pilot;
2. all six territories;
3. a revision that strengthened the relief and removed the decorative trails.

Their delivery note, [`../cartography/art/DELIVERY.md`](../cartography/art/DELIVERY.md), states that the work is original, that no third-party artwork was copied, and that no additional licensing restrictions are imposed. Everything was reviewed against the brief before it was brought in (owner approval, 2026-12-14).

`../cartography/art/` keeps the delivered files exactly as received. To change the art, replace those files and run `npm run atlas:cartography`. The unit test fails if a shipped SVG doesn't match the build, so the shipped files can't drift from the delivery or from the marker positions.

## Layers

The overview's top-level groups, in paint order: `paper`, `terrain`, `relief`, `boundaries`, `landmarks`, `trails`, `relationships`, `routes`, `destinations`, `progress` and `interaction`. Each territory map has the same set without `paper`, with `boundary` and `landmark` in the singular, as in the kit.

The last five layers ship empty for the atlas renderer (#89) to fill. `trails` also ships empty, because the decorative trails were dropped so that they can't be mistaken for Atlas Routes. The other layers refer only to `<defs>`, so hiding any one of them leaves the rest intact.

## Legibility

- **Lines:** boundaries and landmarks are drawn as a light line (`#FFF7EA`) over a dark halo (`#11191F`). One of the two is at least 3:1 against every territory colour and against both theme backgrounds.
- **Grayscale:** each territory has its own relief motif, so neighbours of similar brightness stay apart:
  - Breaker Ridge: hatched ridges;
  - Signal Basin: ripples and contour rings;
  - Deadlock Canyon: strata with rail ties;
  - Phantom Flats: dune bands;
  - The Forge: diagonal hatch;
  - The Last Outpost: stars over swells.
- **Markers:** the relief fades to about 15% within 9 units of each destination, so markers sit on calm ground.
- **Landmarks:** each stays inside its footprint. The test measures the ink bounds, with 0.1 unit of tolerance for rounded line ends.

## Payload

About 38 KB gzipped for all eight files, against the freeze's 750 KB for the atlas's whole initial payload. The unit test caps the art at 40 KB in total, and each territory map at 15 KB, as the brief does.
