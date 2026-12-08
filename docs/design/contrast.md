# Colour contrast (Phase 7.1)

WCAG 2.2 AA ratios for every colour pair the UI uses, in both themes. Token values are in `src/index.css` (from `docs/design/phase1/styles/tokens.json`). `src/theme/contrast.test.ts` checks the same pairs against the CSS, so this table cannot silently drift: change a token or add a pair there first.

Minimums: 4.5:1 for text, 3:1 for large text and for non-text UI (borders that identify a control, focus rings, progress fills, status edges). Disabled controls are exempt and use 55% opacity.

| Foreground | Background | Use | Min | High Noon | Midnight Watch |
|---|---|---|---|---|---|
| `text` | `background` | body text | 4.5:1 | 14.81 | 14.81 |
| `text` | `surface` | text in panels | 4.5:1 | 16.69 | 12.12 |
| `text` | `elevated` | text in nested panels and inputs | 4.5:1 | 17.76 | 9.87 |
| `text` | `selected` | pressed filters, chosen quiz options | 4.5:1 | 14.04 | 7.90 |
| `muted` | `background` | summaries, helper text | 4.5:1 | 6.45 | 10.21 |
| `muted` | `surface` | metadata in panels | 4.5:1 | 7.27 | 8.36 |
| `muted` | `elevated` | metadata in nested panels | 4.5:1 | 7.73 | 6.81 |
| `heading` | `background` | page and section headings | 4.5:1 | 14.81 | 8.26 |
| `heading` | `surface` | headings in panels | 4.5:1 | 16.69 | 6.76 |
| `accent` | `background` | links, eyebrows | 4.5:1 | 5.36 | 7.88 |
| `accent` | `surface` | links and secondary buttons in panels | 4.5:1 | 6.04 | 6.45 |
| `accent` | `elevated` | simulation state label | 4.5:1 | 6.42 | 5.25 |
| `accent-foreground` | `accent` | primary buttons | 4.5:1 | 6.42 | 7.88 |
| `code-text` | `code-surface` | code blocks, test output | 4.5:1 | 14.81 | 15.95 |
| `syntax-keyword` | `code-surface` | highlighted keywords | 4.5:1 | 7.88 | 8.48 |
| `syntax-builtin` | `code-surface` | highlighted builtins | 4.5:1 | 10.08 | 10.86 |
| `syntax-string` | `code-surface` | highlighted strings | 4.5:1 | 10.46 | 11.26 |
| `syntax-number` | `code-surface` | highlighted numbers | 4.5:1 | 8.64 | 9.31 |
| `syntax-comment` | `code-surface` | highlighted comments | 4.5:1 | 6.64 | 7.15 |
| `syntax-decorator` | `code-surface` | highlighted decorators | 4.5:1 | 8.26 | 8.90 |
| `syntax-definition` | `code-surface` | names after def and class | 4.5:1 | 14.81 | 15.95 |
| `border` | `background` | panel and control edges, progress track outline | 3:1 | 3.70 | 4.59 |
| `border` | `surface` | control edges in panels | 3:1 | 4.17 | 3.76 |
| `border` | `elevated` | control edges in nested panels | 3:1 | 4.44 | 3.06 |
| `focus` | `background` | focus ring | 3:1 | 5.36 | 8.26 |
| `focus` | `surface` | focus ring in panels | 3:1 | 6.04 | 6.76 |
| `focus` | `elevated` | focus ring in nested panels | 3:1 | 6.42 | 5.51 |
| `focus` | `selected` | focus ring next to a selected option | 3:1 | 5.08 | 4.41 |
| `progress` | `track` | progress fill against its track | 3:1 | 3.79 | 3.52 |
| `accent` | `selected` | selected option border | 3:1 | 5.08 | 4.20 |
| `success` | `surface` | accepted result edge | 3:1 | 6.94 | 8.25 |
| `warning` | `surface` | warning callout and rejected result edge | 3:1 | 6.87 | 8.56 |
| `warning` | `elevated` | simulation explanation edge | 3:1 | 7.31 | 6.97 |
| `danger` | `surface` | important callout and error edge | 3:1 | 6.54 | 7.07 |

Monaco editor (dark in both themes, see `docs/adr/0004-themes.md`): comments `#6A9955` are 5.33:1 on `#11191F` and 5.74:1 on `#0A1015`; default text `#D4D4D4` is 11.98:1 and 12.90:1.

## Fixes to the kit tokens

The kit's values are used unchanged. Three pairs from the kit fail, so the UI avoids them:

| Pair | High Noon | Midnight Watch | Fix |
|---|---|---|---|
| `track` on `background` | 1.41 | 2.24 | Below 3:1 for a UI part. Every `<progress>` has a 1px `border` outline (3.70 / 4.59 against the page, 4.17 / 3.76 inside panels), styled once in `src/index.css`. The fill against the track stays above 3:1. |
| `accent` on `selected` (text) | 5.08 | **4.20** | Below 4.5:1 in Midnight Watch. Selected and pressed items use `text` on `selected` (14.04 / 7.90); `accent` is only the 3:1 border. |
| `focus` on `code-surface` | **2.76** | 8.90 | The High Noon focus teal is too close to the dark code surface. Focus rings use a 3px offset, so they are drawn on the panel or page around a code block, never on the code surface itself. |

Also avoided: `heading` on `selected` in Midnight Watch (4.41).
