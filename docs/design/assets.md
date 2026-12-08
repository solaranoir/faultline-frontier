# Visual assets: provenance and use (Phase 7.1)

Every asset below is original work drafted for Faultline Frontier and supplied in the 7.1 design kit (`docs/design/phase1/assets/`, added in #93). None is taken from a third-party icon set or stock library. Fonts are third-party and listed separately in `fonts.md`.

| Asset | Kit source | Where it lives in the app | Use |
|---|---|---|---|
| Compass-star mark | `frontier-mark.svg` | Inlined in `src/components/ui/BrandLockup.tsx` (`FrontierMark`) | Always decorative and always beside the live text "Faultline Frontier"; never flattened into an image with the name. Colours are the brand constants `--color-ff-brand-star` / `--color-ff-brand-core` in `src/index.css`, the same in both themes. |
| Favicon | `favicon.svg` | `public/favicon.svg` (copied unchanged) | Browser tab icon. |
| 16 line icons (`arrow`, `book`, `breaker`, `check`, `clock`, `code`, `copy`, `database`, `info`, `menu`, `moon`, `relay`, `reset`, `sun`, `trail`, `warning`) | `icon-*.svg` | Path data inlined in `src/components/ui/Icon.tsx` | 24px grid, 1.7 stroke, round caps, `currentColor`. Decorative by default (`aria-hidden`); a `label` makes one an image with a name. |
| `cross`, `minus` icons | Not in the kit; drawn for this project on the same grid and stroke | `src/components/ui/Icon.tsx` | Failed and skipped test outcomes, where the kit had no glyph. Always paired with text. |
| `lock` icon | Not in the kit; drawn for this project on the same grid and stroke | `src/components/ui/Icon.tsx` | Read-only expedition files, in place of a 🔒 emoji. Always paired with text or an accessible name. |
| Contour pattern | `contour-pattern.svg` | Not used in 7.1 | Decorative outer-surface texture only, never behind prose, code or controls. Kept in the kit until a layout calls for it (7.2 hero and footer). |
| Hero illustration | `frontier-hero.webp` | Not used in 7.1 | Staged for 7.2 (#74). |
| Landing and lesson references | `landing-reference.webp`, `lesson-reference.webp` | Not used | Concept renderings for reference only; not UI assets. |

`public/icons.svg` (the Vite starter sprite) is unused by the app; it predates Phase 7.
