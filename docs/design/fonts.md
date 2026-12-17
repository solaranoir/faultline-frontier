# Fonts (Phase 7.1)

All three families are self-hosted from `public/fonts/` and declared in `src/index.css`. No request goes to a font CDN (checked by `e2e/theme.spec.ts`).

| Family | Role | File | Weights | Source | License |
|---|---|---|---|---|---|
| Fraunces | Display (hero, page and section titles) | `fraunces/fraunces-latin-wght-normal.woff2` (36.6 kB) | variable `wght` 100–900; used at 700–800 | `@fontsource-variable/fraunces` 5.3.0 (Google Fonts build v38), upstream github.com/undercasetype/Fraunces | SIL OFL 1.1, `public/fonts/fraunces/OFL.txt` |
| Inter | Body and UI | `inter/inter-latin-wght-normal.woff2` (48.3 kB) | variable `wght` 100–900; used at 400–700 | `@fontsource-variable/inter` 5.3.0 (Google Fonts build v20), upstream github.com/rsms/inter | SIL OFL 1.1, `public/fonts/inter/OFL.txt` |
| IBM Plex Mono | Labels, metadata, code, telemetry | `ibm-plex-mono/ibm-plex-mono-latin-400-normal.woff2`, `…-500-normal.woff2` (14.7 kB, 14.9 kB) | 400, 500 | `@fontsource/ibm-plex-mono` 5.3.0 (Google Fonts build v20), upstream github.com/IBM/plex | SIL OFL 1.1, `public/fonts/ibm-plex-mono/OFL.txt` |

The files are copied unmodified from the npm packages above (`npm pack`), not installed as dependencies. Each `OFL.txt` is the package's `LICENSE` file. SHA-256:

```
7f9d191d999336d3b9790afa72e1358e50a13b06d4f289341e92a311967a80f9  fraunces/fraunces-latin-wght-normal.woff2
3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62  inter/inter-latin-wght-normal.woff2
08949f728dc52d528e69b1667d15c89a5686a4ee9a296ff90983985f99c380f7  ibm-plex-mono/ibm-plex-mono-latin-400-normal.woff2
01d285447409c8a588692162439a038b8cbd7871309ee20267b0d2d91c6e8e22  ibm-plex-mono/ibm-plex-mono-latin-500-normal.woff2
```

## Load strategy
- **Latin subset only** (the distributor's `latin` files, with their `unicode-range`). Text outside that range falls back per character.
- `font-display: swap`, so text is never invisible while fonts load.
- Fraunces is preloaded in `index.html`, because the first heading on every page uses it. Inter and Plex Mono load on demand.
- Total: 114.5 kB for all four files.

## Fallback stacks
Defined as Tailwind theme tokens (`--font-display`, `--font-sans`, `--font-mono`):

- Display: `"Fraunces", "Fraunces Fallback", Georgia, "Times New Roman", serif`
- Body: `"Inter", "Inter Fallback", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
- Mono: `"IBM Plex Mono", "IBM Plex Mono Fallback", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

`e2e/theme.spec.ts` blocks the font files and checks the page still renders with the fallback stack. All sizes are in `rem`, so browser font-size settings and 200% zoom scale text.

## Size-matched fallbacks
Issue 259: with plain system fallbacks, the swap to Inter re-wrapped lesson-card titles and summaries, and cards below the fold grew by a line or two. Each family's second entry is now a local `@font-face` (in `src/index.css`) whose glyphs are scaled with `size-adjust` so text runs as wide as in the web font, with `ascent-override`, `descent-override` and `line-gap-override` putting the baseline where the web font puts it. The swap then changes glyph shapes but not line breaks. No bytes are downloaded.

| Fallback face | Local font (Linux twin) | Weights | size-adjust | ascent | descent | line gap |
|---|---|---|---|---|---|---|
| Inter Fallback | Arial (Liberation Sans) | 100–449, as Inter 400 | 106.96% | 90.57% | 22.55% | 0% |
| | Arial | 450–549, as Inter 500 | 108.17% | 89.56% | 22.3% | 0% |
| | Arial Bold (Liberation Sans Bold) | 550–649, as Inter 600 | 101.56% | 95.38% | 23.75% | 0% |
| | Arial Bold | 650–900, as Inter 700 | 102.67% | 94.36% | 23.49% | 0% |
| Fraunces Fallback | Times New Roman (Liberation Serif) | 100–549, as Fraunces 400 | 115.67% | 84.55% | 22.05% | 0% |
| | Times New Roman Bold (Liberation Serif Bold) | 550–749, as Fraunces 700 | 115.97% | 84.33% | 21.99% | 0% |
| | Times New Roman Bold | 750–900, as Fraunces 800 | 117.82% | 83.01% | 21.64% | 0% |
| IBM Plex Mono Fallback | Courier New (Liberation Mono) | 400 and 500 | 99.98% | 102.52% | 27.5% | 0% |

**How the numbers are derived** (`docs/design/font-fallback-metrics.py`, which documents the method and how to run it):
- `size-adjust` = the web font's average advance width / the local font's, both measured with fontTools over every lesson title and summary in `src/content/lessons` (the text the cards show). The variable fonts are instanced at each weight the site uses.
- `ascent-override` etc. = the web font's `hhea` ascent, descent and line gap / `unitsPerEm` / `size-adjust` (Chrome scales the overrides by `size-adjust`). All three web fonts set `USE_TYPO_METRICS`, and their typo and `hhea` values agree.
- The local fonts were chosen because each has a metric-compatible Liberation twin on Linux, so one set of numbers fits macOS, Windows and Linux (CI). If neither is installed, the face is skipped and the rest of the stack applies, as before.
- Each fallback face carries its web font's `unicode-range`. A character outside the Latin subset (such as →) therefore still falls through to the system fonts after the swap, as it did before, so pages render exactly as they did once the web fonts have loaded (the visual baselines are unchanged).

Recompute after changing a font file, the weights in use, or a lot of lesson text; the script prints the values to paste into `src/index.css` and this table.

**Measured** at 1440 × 900 in Chromium, home page. macOS uses Arial, and Linux (the pinned Playwright image, as in CI) uses Liberation Sans:

| | macOS before | macOS after | Linux before | Linux after |
|---|---|---|---|---|
| Cards that change height on the swap (of 34) | 8 (+21 to +48 px) | 0 | 16 | 4 (+21 px each, two grid rows) |
| Page height change | +138 px | 0 | +207 px | +42 px |
| CLS from a swap while scrolled to the bottom | 0.038 | 0.0001 | 0.066 | 0.010 |

Linux is not exact because it rounds glyph advances differently: raising Inter's `size-adjust` from 106.96% to 107.6% left the Linux numbers unchanged. The derived values are kept. Other widths on macOS: at 1024 px 4 cards change and the page moves 15 px; at 768 px none change.

**Checked** by `e2e/home-qa.spec.ts`, "web-font swap". With the font files blocked versus loaded, no card may change by more than one line and the trail by more than three. With the font responses held until the view is at the end of the trail, releasing them must shift the layout by less than 0.02 CLS (0.030 before on macOS).

## Updating
Download the new package version with `npm pack <package>@<version>`, copy the same `latin` files and `LICENSE`, and update this table and the hashes. Then recompute the size-matched fallbacks (above).
