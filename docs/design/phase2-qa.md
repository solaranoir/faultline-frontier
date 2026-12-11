# 7.2 Frontier Headquarters: QA report (#95)

QA of the integrated home page on `phase_7/7.0` after #230–#258 merged (2026-12-08). Every row of the kit's test matrix is listed with its evidence. Defects found are filed and linked at the end.

## Commands and outcomes (P2-06-08)

| Check | Command | Result |
|---|---|---|
| Lint | `npx eslint . --ignore-pattern '.claude/**' --ignore-pattern 'prototypes/**'` | pass |
| Types | `npx tsc -b` | pass |
| Unit | `npx vitest run` | pass |
| Build | `npx vite build` | pass |
| End to end | `npx playwright test` (desktop, mobile, desktop-midnight, mobile-midnight) | 1231 passed |
| Visual | `sh e2e/visual-docker.sh` (pinned Playwright image) | 120 passed, no diffs |
| Runner API | `services/runner: .venv/bin/python -m pytest -q` | 385 passed |

## Matrix

| Matrix row | Evidence |
|---|---|
| **Both themes** (P2-06-01) | Every Playwright spec runs in High Noon (`desktop`, `mobile`) and Midnight (`*-midnight`). The `home` baselines in `e2e/visual.spec.ts` cover both themes at 360, 768, 1024 and 1440px. |
| **375, 768, 1024, 1440px in both themes** (P2-06-02, P2-06-09) | `home-{high-noon,midnight}-{360,768,1024,1440}` baselines (360 is the kit's 375 row; the 375px width is checked separately below). `accessibility.spec.ts` "home page at 375px": axe and reflow for a first visit and a returning learner. |
| **320px and 200% zoom** | `accessibility.spec.ts` "reflow at 320px" (home included); `quality.spec.ts` "200% zoom" and "text spacing" (home is a core screen). |
| **No overflow, clipped titles or overlap** | `expectNoHorizontalScroll` at 320 and 375px; `LessonCard.test.tsx` "has exactly one link, carrying the full, untruncated title"; visual baselines reviewed at each width. |
| **Two columns on desktop, one on tablet and mobile** | `home-qa.spec.ts` "catalog columns": two at 1440px, one at 768px and 375px. |
| **No layout shift** (P2-06-07) | `home-qa.spec.ts` "layout shift": CLS below 0.05 at 1440px for a first visit and a returning learner, scrolled to the bottom; stable over 64 parallel repeats. Card art and the hero reserve their boxes (`LessonArtwork.test.tsx`, `ExpeditionHero.test.tsx`). Finding: #259. |
| **Keyboard traversal, focus, menu dismissal** (P2-06-03) | `quality.spec.ts` "keyboard walkthrough" (home, both themes, each width) and "the focus ring stays visible"; `home-catalog.spec.ts` "filters work from the keyboard alone"; `accessibility.spec.ts` "site header with the menu open" (Escape). One tab stop per card: `LessonCard.test.tsx`. |
| **Screen reader** (P2-06-03) | Deferred to the end-of-Phase-7 screen-reader pass, #254 (owner decision, 2026-12-08). |
| **Search label and live result count** | `LessonCatalog.test.tsx` "keeps focus in the search box while typing, and announces the count" (`role="status"`). |
| **Progress semantics** | `MissionControl.test.tsx`; `selectors.test.ts` "rounds the percentage from the same counts the text shows". |
| **Contrast, AA** (P2-06-04) | `src/theme/contrast.test.ts` (every token pair, both themes); axe colour-contrast in every theme project, including the filtered and empty trail states (`home-catalog.spec.ts`). |
| **Reduced motion; forced colours** | `quality.spec.ts` "reduced motion" and "forced colours" (home included). |
| **Curriculum sizes: zero, one, current, expanded** | Zero: `LessonCatalog.test.tsx` "says the curriculum is empty", `MissionControl.test.tsx` "empty curriculum". One: "one lesson: one card, a singular-safe count, and working filters" (found the defect fixed below). Current (34): every e2e spec. Expanded (120): "an expanded curriculum of 120 lessons". `selectors.test.ts` "grows its total when a lesson is added to the registry". |
| **Progress 0, partial, 100%; first visit, returning, all complete, empty** | `selectors.test.ts` (first visit, returning, only cleared lessons, all cleared, empty) and `MissionControl.test.tsx` (each state's CTA); visual baselines for first visit and returning. |
| **Unavailable "most recent" fallback; stale IDs** | `selectors.test.ts` "returning: skips cleared lessons even when they are the newest activity" and "ignores stale or unknown lesson ids in saved progress". |
| **Search whitespace and case; combined filters; reset; no matches** (P2-06-06) | `catalog-filters.test.ts` (trimmed and case-insensitive search, whitespace-only search, each filter, AND combination, reset, nothing matches); `LessonCatalog.test.tsx` (URL state, back and forward, reset focus); `home-catalog.spec.ts` (search plus filter plus reset through the URL; distinct no-matches state). |
| **Missing or broken images; unknown family or category** (P2-06-05) | `home-qa.spec.ts` "with every WebP blocked, every card still shows its title and a working fallback" and "with the hero image blocked, the hero keeps its box and its text". `LessonArtwork.test.tsx` "moves down the chain on each load error and ends on the neutral mark". `artwork-manifest.test.ts` "returns nothing for an unknown family and category". |
| **Routes, grading, simulations, challenges, persistence unchanged** | `registry-baseline.test.ts` (IDs, activities, answer keys and completion rules unchanged); `MissionControl.test.tsx` "visiting a lesson records nothing"; the full journey specs; runner pytest. |
| **Image bytes and loading** | `home-qa.spec.ts` "the hero loads eagerly at high priority; card art is lazy and deferred": every card image is `loading="lazy"`, and without scrolling the browser fetches only some card art. Sizes: hero 121 KB (800w), 188 KB (1200w), 271 KB (1600w); phone hero 162 KB (800w), 272 KB (1200w). Card art 49–74 KB at 300w (median 66) and 117–200 KB at 600w (median 168), chosen by `srcset`. Fallback SVGs at most 2.1 KB. |

## Acceptance criteria

- **Every matrix row has evidence:** yes, above. The screen-reader part is deferred to #254 by owner decision.
- **Home baselines committed in both themes:** yes, `e2e/__screenshots__/home-*` (approved on #252, #253 and #255).
- **Required original artwork reviewed and present (#71):** all 34 mission images merged in #220–#223. The family and category fallbacks were redrawn in #231 (#225).
- **Defects filed and linked:** below.

## Defects and findings

| Issue | Severity | Status |
|---|---|---|
| With a single lesson, the count read "Showing all 1 lessons" | Low | Fixed in this PR (`LessonCatalog.tsx`), with tests |
| #259: the web-font swap re-wraps card text (CLS 0.073 if the view is already at the bottom of the trail) | Low | Filed; not blocking |
| #260: card art fills the card's height (cropped) instead of holding 3:4 | Decision | Decided 2026-12-08: keep the crop (option 1). The comment and tests now say so; `home-qa.spec.ts` guards it. No baseline change |

## Sign-off

Ready for owner sign-off. No open decisions; the remaining finding (#259) is low severity and not blocking.
