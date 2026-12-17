# Field Passport art: delivery record

The 29 pieces in `art/` are the commissioned art for 7.6 (#115), brought in exactly as delivered. `manifest.json` lists them with their kind, title and alt text. The kit's placeholders in `../assets/` are kept only as kit source: `src/content/passport/art.test.ts` fails if the manifest points at any of them.

## Licence

From the artist's Round 2 delivery note: "23 original native vector drawings, using the supplied brief and approved Round 1 frames. No new hues. Project may use and modify these drawings without restriction." The Round 1 note: "Original vector paths, no external artwork."

## Review rounds (2026-12-15)

| Round | Pieces | Outcome |
|---|---|---|
| Round 1 | the six Breaker Ridge pieces (#114 slice) | Flat icon style, thin strokes, text-like rules and a check mark. Sent back. |
| Round 1, revised | the same six | Five approved. The Cascade seal was sent back twice: its water read as a pipe, then as the letters "SA". The third version was approved. |
| Round 2 | the other 23 | 18 approved. Sent back: the Forge shield (a "T"), the Concurrent Frontier seal, the Deadlock Canyon stamp (an "X"), the outline-only Forge stamp, and Meridian Blackout (missing its orbit ring). |
| Round 2, revised | those five | Four approved. The Concurrent Frontier seal's lever read as a check mark; its next version was approved. |

## Checked here

- **By test** (`art.test.ts`):
  - each file parses on its template's canvas;
  - the exact top-level structure, and the brief's title;
  - no text, raster, style, filter, mask or external reference;
  - prefixed ids, and references only into the file's own `defs`;
  - palette-only colours;
  - the ink outline and paper rim;
  - lines at least 0.75 units;
  - each file's gzipped size cap, and 60 KB for the set (23.0 KB as delivered);
  - the label zones exactly as templated, with nothing painted over them;
  - the darker line shades for Phantom Flats and Deadlock Canyon.
- **By review**, in Chromium:
  - every piece on the light and dark pages, in grayscale, and at 48 px, faded as the site shows unearned pieces;
  - no letter-like shapes.

## Still to check, once the passport pages exist

These are #115's remaining acceptance criteria, all of which need the UI (#116 onward):
- label text in the cover and card label zones, with the real fonts: no clipping and no border overlap;
- thumbnails with the adjacent label;
- print approval at actual size.

Optional, for a later pass: the six Round 2 shields don't carry the Breaker Ridge shield's flank hatching.
