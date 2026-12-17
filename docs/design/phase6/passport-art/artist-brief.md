# Artist brief: Field Passport credentials

A self-contained brief for an illustrator or illustration agent outside the project. Hand over this file with the package listed under "What you receive". Everything needed is in this brief and those files; there's no need to read the application's code.

---

## Prompt

You are illustrating the **Field Passport** of *Faultline Frontier*, a learning site for reliability engineering told as a western frontier. The site already has a frontier atlas of six territories, drawn as a mid-century expedition survey map (`references/atlas-breaker-ridge.svg`). The Field Passport is the learner's record of what they've shown they can do: it collects territory **stamps**, competency **endorsements**, qualification **shields** and route **seals**, plus three printable confirmation **cards**.

Your job is to draw **29 original vector pieces** in one consistent style: the **"Expedition Credentials"** look of scientific expedition passports, aviation logbooks, amateur-radio QSL cards and mission insignia, from the 1950s and 60s. They should feel like official documents that were stamped, embossed and printed: engraved line work, limited flat colour, and print and ink texture made from vector marks. Avoid digital gradients, glows and 3D.

The project's placeholders (`placeholders/*.svg`) show what each piece is, but **not** how it should look. All five seals and all three cards are identical there, and every placeholder has baked-in text, which is forbidden. Start instead from `artist-sample-stamp-breaker-ridge.svg` and the templates.

**Work in two rounds.** First deliver the six **Breaker Ridge pieces** marked "Round 1" in the table below, for review. Do the other 23 only once Round 1 is approved.

### Each kind has its own silhouette

Every kind has a different outer shape, so a learner can tell them apart without colour or labels. Pieces of the same kind differ by their **motif**.

| Kind | Count | Canvas | Silhouette | Character |
|---|---|---|---|---|
| Passport cover | 1 | `cover-240x340` | Portrait book cover with rounded corners | Navy cloth (`#1C2B34`) with a brass-foil (`#E9A33C`) emblem: a compass rose **without letters**, ringed by the six territory motifs. A worn cloth edge |
| Territory stamp | 6 | `emblem-160` | **Round** rubber-stamp impression: a double ring with ticks | Single territory-colour ink on paper, with uneven ink. The motif is the territory's **landmark scene** |
| Competency endorsement | 6 | `emblem-160` | **Landscape rectangle with clipped corners** and a perforated (rouletted) edge, about 148 by 104 units, centred | A consular visa block in the territory colour. The motif is the territory's **tool or object** (see the table), drawn as an engraved vignette |
| Qualification shield | 7 | `emblem-160` | **Heraldic shield** with a pointed base, like an embroidered patch | A field in the territory colour with a stitched border. The motif is the territory's landmark as a **heraldic charge**: bold, simplified, centred |
| Route seal | 5 | `emblem-160` | **Scalloped rosette** (an embossed foil seal) with **two ribbon tails** below | Brass (`#E9A33C`) and ink, with an embossed look from fine radial lines. The motif is the route's own emblem |
| Confirmation card | 3 | `card-420x270` | **Landscape QSL card** with a printed border | Paper (`#FFF7EA`). The art band on the left carries the card's emblem, and the border has airmail or logbook character. The label zone stays clear |
| Capstone insignia | 1 | `emblem-160` | **Oval mission patch** with an orbit ring | Navy, brass and Last Outpost night. Draw it last: the site may not use it |

### The 29 pieces

Use the **file** names and the **title** (the `<title>` element) exactly as given.

| File | Title | Colours | Motif | Round |
|---|---|---|---|---|
| `passport-cover.svg` | Field Passport cover | `#1C2B34`, `#E9A33C` | Compass rose (no letters) ringed by the six territory motifs | 1 |
| `stamp-breaker-ridge.svg` | Breaker Ridge stamp | `#C65332` | Storm Relay Station: a lattice transmission tower on jagged peaks | 1 |
| `stamp-signal-basin.svg` | Signal Basin stamp | `#278C8C` | Great Antenna Array: dish antennas in a basin | 2 |
| `stamp-deadlock-canyon.svg` | Deadlock Canyon stamp | `#B58A55`, lines `#8A6436` | Junction Crossing: two rail lines meeting at a canyon | 2 |
| `stamp-phantom-flats.svg` | Phantom Flats stamp | `#E9A33C`, lines `#9A6412` | The Archive Vault: low ledger buildings on open flats | 2 |
| `stamp-the-forge.svg` | The Forge stamp | `#705944` | Frontier Engineering Works: workshops and chimneys | 2 |
| `stamp-the-last-outpost.svg` | The Last Outpost stamp | `#1C2B34` | Meridian Observatory: a domed observatory at night | 2 |
| `endorsement-breaker-ridge.svg` | Breaker Ridge endorsement | `#C65332` | A knife-switch circuit breaker | 1 |
| `endorsement-signal-basin.svg` | Signal Basin endorsement | `#278C8C` | A telegraph key and sounder | 2 |
| `endorsement-deadlock-canyon.svg` | Deadlock Canyon endorsement | `#B58A55`, lines `#8A6436` | A rail switch lever and interlocking frame | 2 |
| `endorsement-phantom-flats.svg` | Phantom Flats endorsement | `#E9A33C`, lines `#9A6412` | A bound ledger with a wax-sealed entry | 2 |
| `endorsement-the-forge.svg` | The Forge endorsement | `#705944` | An anvil and gear | 2 |
| `endorsement-the-last-outpost.svg` | The Last Outpost endorsement | `#1C2B34` | A brass telescope on a tripod | 2 |
| `qualification-br.svg` | Resilience Engineering | `#C65332` | Storm Relay tower | 1 |
| `qualification-sb.svg` | Distributed Communications | `#278C8C` | Antenna dish with signal rings | 2 |
| `qualification-dc.svg` | Concurrency Engineering | `#B58A55` | Crossed rails | 2 |
| `qualification-pf.svg` | Data Integrity Engineering | `#E9A33C` | Vault door | 2 |
| `qualification-fg.svg` | Python Systems Engineering | `#705944` | Gear with a hammer | 2 |
| `qualification-lo.svg` | Observability & Diagnostics | `#1C2B34` | Observatory dome | 2 |
| `qualification-xt.svg` | Distributed Systems Reliability & Testing | `#1C2B34`, `#E9A33C` | A surveyor's compass over a six-part field, one part per territory | 2 |
| `seal-surviving-the-cascade.svg` | Surviving the Cascade seal | `#E9A33C`, ink | A breaker tower holding back a stepped waterfall | 1 |
| `seal-integrity-trail.svg` | The Integrity Trail seal | `#E9A33C`, ink | A ledger and a key | 2 |
| `seal-concurrent-frontier.svg` | The Concurrent Frontier seal | `#E9A33C`, ink | Parallel rail lines joining at a switch | 2 |
| `seal-signals-in-the-dark.svg` | Signals in the Dark seal | `#E9A33C`, ink | A signal lantern with rays | 2 |
| `seal-reliability-engineers-trail.svg` | The Reliability Engineer's Trail seal | `#E9A33C`, ink | A surveyor's transit on a tripod | 2 |
| `card-qualification.svg` | Qualification confirmation card | paper, ink, `#17696B` | A shield silhouette with laurel sprigs | 1 |
| `card-experiment.svg` | Experiment confirmation card | paper, ink, `#17696B` | An oscilloscope trace and a lab flask | 2 |
| `card-expedition.svg` | Expedition confirmation card | paper, ink, `#17696B` | A map fragment with a dashed trail and a compass | 2 |
| `meridian-blackout.svg` | Meridian Blackout insignia | `#1C2B34`, `#E9A33C` | The observatory under a darkened meridian line and stars | 2 (last) |

### Style rules
- **Palette:** use the colours each piece lists, plus tints and shades of them (including the two line shades below), and the shared neutrals: paper `#FFF7EA`, page `#F9E8D3` and ink `#11191F`. Introduce no other hues. The territory colours match the atlas.
- **Edges that read on both pages:** the site shows these pieces on a light page (`#F9E8D3`) and on a dark one (`#11191F`). Give every silhouette a **2-unit ink (`#11191F`) outline**, with a **paper (`#FFF7EA`) rim at least 3 units wide** just inside it. The sample shows how.
- **Line contrast:** meaningful lines and motifs need at least **3:1** against what they sit on. On paper (`#FFF7EA`), two territory colours are too light for line work:
  - Phantom Flats amber `#E9A33C` is 2.0:1, so draw its lines in `#9A6412` (4.7:1);
  - Deadlock Canyon tan `#B58A55` is 2.9:1, so draw its lines in `#8A6436` (5.0:1).

  Keep the base colours for fills and fields. The seals' brass works as a field under ink line work, and brass on navy is 6.8:1.
- **Readable at 48 px:** the site shows a piece at 48 px with its title as page text beside it. The motif inside the guide's magenta zone must be recognisable at that size. Main strokes should be at least 4 units on the 160-unit canvases. Fine lines are for texture only.
- **Grayscale and print:** pieces of the same kind must stay distinguishable in grayscale, by motif. Cards print at **140 by 90 mm** (420 units is 140 mm), so keep every printed line at least 0.75 units wide.
- **The site shows unearned pieces faded and in grayscale.** Check that each piece still reads at 40% opacity in grayscale.

### Hard constraints (the site breaks if any of these change)
1. **Canvas is fixed.** Use the template's `viewBox`: `0 0 160 160`, `0 0 240 340` or `0 0 420 270`. Nothing visible may fall outside the template's cyan safe area.
2. **Structure is fixed.** The top-level children are exactly `<title>`, `<defs>` and `<g id="art">`, in that order. Remove the `guides` group before delivery.
3. **Label zones stay clear.** On the cover and the cards, keep `<rect id="label-zone">` exactly as given. Nothing else may overlap it, because the site sets live text there.
4. **No text in the art.** No `<text>`, lettering, numerals or letter-like shapes anywhere: no "PASSPORT", initials, dates or compass letters. The site sets every title, name, date and status as live text.
5. **Plain SVG only.** No raster images (`<image>`, base64), `<style>`, scripts, filters, masks with images, external fonts or links. Every `url(#…)` must point into the file's own `<defs>`. **Prefix every `id`** with the file's name, for example `stamp-breaker-ridge-hatch`, because the site may inline several pieces on one page.
6. **Size.** Each 160-unit piece is at most **2.5 KB gzipped**; the cover and each card at most **5 KB gzipped**; all 29 together at most **60 KB gzipped**. Prefer `<pattern>`, `<use>` and repeated paths to thousands of unique nodes, and round coordinates to one decimal place.
7. **Originality.** All work must be your own original drawing, licensed to the project with no restrictions. Don't trace or copy real passports, insignia, seals, emblems or other artists' work. Don't reproduce any real government, agency or mission insignia, and don't imitate a named living artist's style. Record any references you used for mood in your delivery note.

### Delivery
- Round 1 is the six "Round 1" files; Round 2 is the remaining 23. Use the exact file names in the table.
- Include a short note covering:
  - what you drew;
  - any colour tints you added;
  - each file's size gzipped;
  - the references you used for mood;
  - confirmation that the work is original and licensed to the project.
- Check each file against "Self-check" below before sending it.

### Self-check
- [ ] The file opens in a browser, and the `viewBox` matches its template.
- [ ] The top-level children are exactly `title`, `defs` and `art`, and there is no `guides` group.
- [ ] There is no text, raster or style element, no external reference, and every `id` is prefixed with the file name.
- [ ] On the cover and cards, the `label-zone` rect is unchanged and nothing overlaps it.
- [ ] It reads on `#F9E8D3` and on `#11191F`, at 48 px, in grayscale, and at 40% opacity.
- [ ] Its silhouette matches its kind, and its motif differs from the others of that kind.
- [ ] It's within its size limit.

---

## What you receive
- `artist-brief.md`: this file.
- `artist-sample-stamp-breaker-ridge.svg`: an annotated sample of the Breaker Ridge stamp, showing the structure, palette, edge rule and line weights. Start here. You may redraw it entirely.
- `templates/`: `emblem-160.svg`, `cover-240x340.svg` and `card-420x270.svg`, with guides for the safe area, the 48 px motif zone and the label zones.
- `placeholders/`: the 29 current placeholders. Use them only for what each piece is, not for how it looks.
- `references/atlas-breaker-ridge.svg` and `references/atlas-symbols.svg`: the approved atlas art, whose palette and territory motifs the passport should match.
- `references/theme-tokens.json`: the site's colours in both themes.
- `preview.png`: the sample on both page colours, at 48 px and in grayscale.

## For the project (not part of the prompt)
- **Decided in #369:** commission the outside artist, as for the 7.5 atlas. The passport UI is built against the placeholders meanwhile, and a release check fails while any placeholder remains in the manifest.
- **Seals are for Atlas Routes** (#365, item 4), so the five seals match the five routes in `src/content/atlas/routes.ts`.
- **How delivered art is brought in:** delivered files go into `docs/design/phase6/passport-art/art/` exactly as received. #115's tests check:
  - each file parses and has its template's `viewBox`;
  - the top-level structure;
  - no text, raster, style or external references, and prefixed ids;
  - the label zones are untouched and clear;
  - the gzipped sizes;
  - the 3:1 edge contrast on both page colours, using the ink outline and paper rim.

  Alt text lives in the project's manifest, not in the art.
- **Delivered and approved (2026-12-15):** all 29 pieces are in `art/`, listed in `manifest.json`; see `DELIVERY.md` for the rounds and the licence.
- **Review in two rounds:** Round 1 is the Gate C Breaker Ridge slice (#114): the cover, the Breaker Ridge stamp, endorsement and shield, the Surviving the Cascade seal, and the qualification card. Then Round 2.
