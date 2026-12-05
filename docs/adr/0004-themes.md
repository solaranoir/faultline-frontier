# 0004: Themes: High Noon and Midnight Watch

- Status: proposed, 2026-12-05 (the default rule needs sign-off on #68)
- Issues: #68 (theme preference), #69 (tokens), #81 (Phase 7)

## Context
Until Phase 7 the app was dark only, with five ad hoc `frontier-*` colours and hard-coded Tailwind palette classes. The 7.1 kit (`docs/design/phase1/`) defines two themes with the same layout and one set of semantic roles (`styles/tokens.json`). The kits disagree on the default: the 7.1 README proposes following the system preference; the 7.2–7.5 freezes say "Midnight Watch default; High Noon alternate. Preserve existing preference."

## Decision
- **Two themes, one layout.** High Noon (light: parchment background, dark ink, teal accent) and Midnight Watch (dark: deep-space background, parchment text, solar-gold headings and focus). Components use only the semantic roles (`bg-ff-surface`, `text-ff-muted`, `border-ff-border`, …), never raw colours; `src/theme/no-raw-colors.test.ts` enforces this for `src/components`.
- **Default rule.** A saved explicit choice always wins. Otherwise follow the OS `prefers-color-scheme`. With no OS preference, Midnight Watch, which is also how the app looked before Phase 7. In code: `prefers-color-scheme: light` gives High Noon, anything else gives Midnight Watch.
- **Applied before first paint.** An inline script in `index.html` sets `<html data-theme="high-noon" | "midnight">` and the `theme-color` meta before any CSS or app code runs. `src/theme/theme.ts` holds the same rule for the app; the two must stay in step (a Vitest check compares the `theme-color` values with the tokens).
- **No JavaScript.** `src/index.css` defaults to Midnight Watch and switches to High Noon under `prefers-color-scheme: light` when no `data-theme` is set.
- **Storage.** The explicit choice is stored in `localStorage` under `faultline-frontier:theme` (`"high-noon"` or `"midnight"`), separate from learner progress (`faultline-frontier:progress:v1`). All access is wrapped in try/catch: when storage is blocked the theme follows the OS, and a choice still applies for the current visit.
- **OS changes** are followed live while there is no saved choice.
- **Code surfaces stay dark in both themes.** `code-surface` is `#11191F` in High Noon and `#0A1015` in Midnight Watch, with parchment `code-text`. Monaco uses two themes based on `vs-dark` (`faultline-high-noon`, `faultline-midnight`, in `src/theme/monaco-themes.ts`) whose editor background is that theme's `code-surface`, and whose comment colour is `#6A9955` (5.3:1 and 5.7:1; the default text `#D4D4D4` is 12:1 and 12.9:1).
- **Toggle.** A theme control in the site header (#73) with an accessible name and its state exposed. It sets an explicit choice. There is no "follow system again" control in 7.1; clearing site data restores it.

## Consequences
- Playwright projects run in a light colour scheme by default, so `desktop` and `mobile` exercise High Noon; `desktop-midnight` and `mobile-midnight` re-run the accessibility suite in Midnight Watch.
- Any new colour must be added as a role in both themes, with its pairs added to `src/theme/contrast.test.ts` and `docs/design/contrast.md`.
- If the product owner prefers the freezes' wording (always Midnight Watch unless the learner chooses), change one line in each of `index.html`, `src/theme/theme.ts` and the no-JS block in `src/index.css`.
