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

- Display: `"Fraunces", Georgia, "Times New Roman", serif`
- Body: `"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
- Mono: `"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

`e2e/theme.spec.ts` blocks the font files and checks the page still renders with the fallback stack. All sizes are in `rem`, so browser font-size settings and 200% zoom scale text.

## Updating
Download the new package version with `npm pack <package>@<version>`, copy the same `latin` files and `LICENSE`, and update this table and the hashes.
