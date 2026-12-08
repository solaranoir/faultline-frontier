# Phase 7.2 architecture gate: Frontier Headquarters

Gate for sub-phase 7.2 (issue #94, tracker P2-01-01 to P2-01-05). Recorded 2026-12-06 against `phase_7/7.0` at `c28c54b` (merge of #153). It audits what the home page depends on, reconciles the kit inventory with the live registry and proposes file ownership. It changes no product code.

Sources: [7.2 kit](phase2/README.md), [DESIGN-FREEZE](phase2/docs/DESIGN-FREEZE.md), [COMPONENT-CONTRACTS](phase2/docs/COMPONENT-CONTRACTS.md), [AGENT-ORCHESTRATION](phase2/docs/AGENT-ORCHESTRATION.md), [TEST-MATRIX](phase2/testing/TEST-MATRIX.md), the 7.1 baseline ([baseline.md](baseline.md), #83).

**Status: blocked on 7.1 sign-off.** Everything below is ready for review, but the orchestration rule is "confirm Phase 1 complete or stop and report blockers", and 7.1 is not signed off yet (P2-01-01 below). Workstream issues (#71, #74, #75, #76, #77) should not start until the owner approves the 7.1 sign-off and the decisions in the last section.

## P2-01-01 Verify 7.1

| 7.1 item | Issue | State on `phase_7/7.0` |
|---|---|---|
| Baseline | #83 | Closed. `docs/design/baseline.md` |
| Tokens, fonts, spacing, type scale | #69 | Closed (#146) |
| Theme preference | #68 | Closed. Default rule decided 2026-12-05: saved choice, then OS, then Midnight Watch |
| Brand mark, favicon, icons | #70 | Closed (#147) |
| Primitives | #84 | Merged (#148). Panel and ProgressBar are first rendered on pages by #155 |
| Header, nav, breadcrumb | #73 | 7.1 part merged (#150, #153). P2-03-01 is 7.2 scope. Real screen-reader check still open |
| Apply primitives to pages | #79 | Merged (#152) |
| Verification, visual regression, sign-off | #80 | #155 open with CI green (also fixes 320px reflow on four lessons and one challenge). Not merged. Needs the owner's sign-off |

**Blockers:** #155 (#80) is not merged, and its sign-off (screenshots in both themes, unresolved issues) needs the owner. The visual baselines from #80 are what 7.2's QA (#95) compares against.

## P2-01-02 Routes and components

Routes are unchanged since the baseline except for the layout route: `src/components/learning/LearningRoutes.tsx` wraps every route in `SiteLayout` (skip link, `SiteHeader`, `<Outlet />`). 7.2 needs **no new route**; everything happens on `/`.

What `/` renders today (`src/components/learning/LessonCatalogPage.tsx`, one file, 150 lines):

| Freeze section | Today | 7.2 component (contract name) | Issue |
|---|---|---|---|
| Header | `SiteHeader` (brand lockup, Trail and Field Reference, theme toggle), 64px from 768px | `FrontierHeader`: already satisfied by `SiteHeader`; P2-03-01 is a check, not a rebuild | #73, #74 |
| Expedition Hero | In-page `<header>`: eyebrow "Noir Forge // Field Training", h1, subtitle, link to Field Reference. No artwork | `ExpeditionHero` (full and compact) | #74 |
| Mission Control | Trail completion `<progress>` and "N of M lessons fully cleared". No resume, no CTA | `MissionControl`, `TrailProgress` (use the `ProgressBar` primitive) | #75 |
| Learning Trail controls | None | `LessonFilters`, `CatalogEmptyState` | #77 |
| Catalog | `<ol>` of cards in registry order, two columns from `sm`; number, category, minutes, linked title, summary, per-lesson `<progress>`, percent or "Cleared" | `LessonCatalog`, `LessonCard`, `LessonArtwork`, `MissionStatus` | #76 |
| Footer | None | `FrontierFooter` | #74 |

Reusable pieces from 7.1: `Button`/`ButtonLink`, `Panel`, `Chip`/`ChipList`, `ProgressBar`, `ItemList`, `TextLink`, `PageMain`, `Icon` (16 icons), `BrandLockup`, `useDocumentTitle` (all in `src/components/ui/`).

Existing artwork: `src/assets/hero.png` (16 KB, unused by the current home page). The kit supplies `phase2/assets/hero/expedition-desktop.webp` (500 KB) and `expedition-mobile.webp` (168 KB), six family SVG drafts, two category SVGs and a contour pattern. No per-lesson illustration exists: all 34 manifest entries are `pending-original-art`.

## P2-01-03 Progress and persistence

Unchanged since the baseline (`git diff 824105f` shows no change under `src/progress`, `src/content` or `src/schemas` on `phase_7/7.0`).

- `localStorage["faultline-frontier:progress:v1"]`, `version: 1`, Zod-validated; corrupt data falls back to empty progress.
- Per lesson slug: `lessonCompletedAt`, `simulationCompletedAt`, `quizAttempts[] {score, passed, completedAt}`, `challengeAttempts[] {score, passed, verdict, completedAt}`.
- Completion: lesson + simulation + passed quiz + passed challenge (each only if the module has it); labs never count. Trail "fully cleared" is 100%.
- Separate keys: theme (`faultline-frontier:theme`), challenge drafts.

The freeze needs two signals:

| Signal | Exists? | Options (decision needed, see below) |
|---|---|---|
| **Returning learner** (compact hero) | No visit record. The only reliable signal is "any lesson has recorded progress" | (a) returning = any recorded progress. (b) Always the full hero and flag the gap. (c) A new visit flag, which is new persistence and needs approval. The freeze forbids adding it silently |
| **Latest accessed unfinished lesson** (Resume) | No access record. Every progress event has a timestamp, so "the unfinished lesson with the most recent recorded activity" is derivable | (a) most recent recorded activity among unfinished lessons, falling back to (b). (b) The contract's fallback: first in-progress lesson in registry order, else first incomplete, else first lesson. (c) A new "last opened" record, which needs approval |

Note that (a) for Resume means "latest progress", not "latest accessed": opening a lesson without completing anything is not recorded. The contract says "do not infer completion from visits", which neither option does.

**Parallel work that touches this model.** `phase_4/4.0` (Bounty Board, not yet merged into `phase_7/7.0`) adds `labRuns[]` to lesson progress (4.3) and adds Greenhorn warm-up challenges to three existing modules (4.4): `duplicate-writes`, `distributed-systems-failure-recovery-01` and `deadlines-and-concurrency`. When those merge:
- those three modules gain a challenge milestone, so a learner who had cleared one drops from 100% to 75% until the challenge is passed. The trail count and Mission Control both change for them;
- the registry guard from #155 (`src/content/registry-baseline.test.ts`) will fail on those three entries, as designed, and must be regenerated as an approved change;
- `labRuns[].completedAt` becomes one more activity timestamp for option (a) above.

## P2-01-04 Registry reconciliation

Compared `phase2/docs/lesson-inventory.csv` and `phase2/assets/asset-manifest.json` with `learningPath` (the registry snapshot `src/content/registry-baseline.json` from #155):

- Registry: 34 modules. Inventory: 34 rows. Manifest: 34 entries.
- No slug is in the registry but missing from the inventory or the manifest, and no inventory or manifest slug is missing from the registry. **No lesson needs a new art brief today**, so nothing new goes to #71.
- Families in the manifest: breaker-ridge 11, phantom-flats 10, signal-basin 5, forge 3, deadlock-canyon 3, last-outpost 2. Every entry is `pending-original-art`.
- Categories in the registry: `distributed-systems` 31, `python` 3. The kit has a category SVG for each.

Implementations must read counts from `learningPath` and treat the manifest as optional per slug (fallback chain: mission art, family, category, neutral mark). Nothing may hard-code 34. A module added later (for example from #34) without a manifest entry must fall through to the category fallback, and a test should cover an unknown slug, family and category.

## P2-01-05 Baseline tests and screenshots

Reuse rather than re-capture:

- Pre-redesign screenshots: `docs/design/baseline/` (#83).
- 7.1 visual baselines: `e2e/__screenshots__/` from #155 (#80) (home at 360, 768, 1024 and 1440px in both themes, plus the other pages). 7.2 will change the `home-*` images on purpose; every other image should stay identical, which is the regression check that lesson pages did not change.
- Checks to run on every 7.2 PR: `npm run lint`, `npx tsc -b`, `npm run test:run`, `npm run test:e2e` (includes `quality.spec.ts` once #155 merges) and the CI `visual` job.
- 7.2's TEST-MATRIX asks for **375px**, where 7.1 and #80 use **360px**. Proposal: keep 360 for screenshots and add 375 to the home axe and reflow checks (decision below).

## Proposed ownership map

From AGENT-ORCHESTRATION, mapped to real files. Files marked *new* do not exist yet. Shared types and route changes need coordinator (owner) approval.

| Workstream | Issue | Owns | Must not edit |
|---|---|---|---|
| Artwork | #71 | `src/assets/artwork/**` (*new*: hero crops, family and category SVGs, approved mission WebPs), `src/content/artwork-manifest.ts` (*new*, typed manifest of approved files only) | Components |
| Visual | #74 | `src/components/home/ExpeditionHero.tsx`, `FrontierFooter.tsx`, `HomeLayout.tsx` (*new*), `src/components/ui/SiteLayout.tsx` (footer slot), `SiteHeader.tsx` (P2-03-01 changes only) | Catalog, Mission Control |
| Catalog | #76, #77 | `src/components/home/LessonCatalog.tsx`, `LessonCard.tsx`, `LessonArtwork.tsx`, `LessonFilters.tsx`, `CatalogEmptyState.tsx`, `MissionStatus.tsx` (*new*), `src/components/home/catalog-filters.ts` (*new*, pure filtering) | Progress model, manifest data |
| Continuity | #75 | `src/progress/selectors.ts` (*new*, pure: trail progress, resume candidate, returning flag), `src/components/home/MissionControl.tsx`, `TrailProgress.tsx` (*new*) | `progress-schema.ts`, `progress-storage.ts`, `ProgressProvider.tsx` (no schema change without approval) |
| Integration | coordinator | `src/components/learning/LessonCatalogPage.tsx` (composes the sections; it shrinks to a page shell), `LearningRoutes.tsx` (no change expected) | |
| QA | #95 | `e2e/home*.spec.ts` (*new*), updated `home-*` baselines in `e2e/__screenshots__/` | Product code |

Order: Continuity selectors and the artwork manifest type first (others depend on them), then Visual, Catalog and Mission Control in parallel, then integration in `LessonCatalogPage.tsx`, then QA.

## Decisions for the owner

1. **7.1 sign-off.** Review and merge #155, including its screenshots and unresolved issues. 7.2 starts after that.
2. **Returning-learner signal:** (a) any recorded progress, (b) always the full hero for now, or (c) approve a new visit flag.
3. **Resume rule:** (a) most recent recorded activity, else the registry-order fallback, (b) registry-order fallback only, or (c) approve a "last opened" record.
4. **Field Reference on the home page.** Today the hero links to it, and the nav has it too. Keep the in-hero link, move it to the footer, or drop it from the home page (nav only)? (#72 covers nav items.)
5. **Footer content.** The 7.2 board shows "Noir Forge: A Solara Radio project". Confirm the wording and which links (only existing routes) appear.
6. **Hero artwork.** Approve the kit hero crops (`expedition-desktop.webp` is 500 KB, over a sensible budget; it would need re-encoding) and decide whether the six family SVG drafts can ship as fallbacks before original mission art exists. The kit says final sign-off (#95) needs every original or an explicit deferral.
7. **Phase 4 merge order.** Should `phase_4/4.0` (new challenges on three modules, `labRuns`) merge into `phase_7/7.0` before 7.2 Mission Control starts? It changes completion totals that Mission Control shows.
8. **375 vs 360px** for the 7.2 test matrix.
9. **Nav destinations (#72)** remain open; 7.2 adds no nav item, so this does not block 7.2.

## Update, 2026-12-08: state after Phases 4–6 merged

Re-audited against `phase_7/7.0` at `bf67a72` (after #216, #218 and the art PRs #220–#223). The sections above are kept as written on 2026-12-06. This records what has changed since.

**P2-01-01, 7.1:** #155 merged. #73, #79 and #84 are closed. #80 has every automated item ticked (120 visual baselines, including the Bounty Board, Marshal's Log and expedition screens). **Still open: the owner's sign-off and a screen-reader session** (#80; a VoiceOver script is posted there). The gate stays blocked on that one item.

**P2-01-02, routes and components:** `LessonCatalogPage` now also renders two sections the freeze doesn't cover:
- the **"Today's bounty" teaser** (Phase 4);
- **Frontier Expeditions** (Phase 6).

Their placement on the 7.2 page is **#227**. The header nav has four items (Trail, Bounty Board, Marshal's Log, Field Reference; #72 closed).

**P2-01-03, progress:** the model gained:
- `labRuns[]` on each lesson (4.3). These are not a completion milestone.
- `expeditions[slug].runs[]` (6.7).

Both are timestamped activity for the returning-learner and Resume options. Phase 4's warm-up challenges are **optional** (#158), so completion totals didn't change when Phase 4 merged. Still nothing records visits.

**P2-01-04, registry:** still 34 lessons. The kit inventory matches `learningPath` exactly: slugs, titles, categories, difficulty and minutes, differing only in order (the CSV is alphabetical; the catalog keeps registry order). `registry-baseline.json` was regenerated with approval for the five lessons that gained challenges (#216). **Mission art:** all 34 lessons have approved art, merged in #220–#223, and `src/content/artwork-manifest.test.ts` checks that every lesson resolves to an existing file.

**P2-01-05, baseline:** 120 visual baselines (was 96). Vitest has 872 tests.

### The nine decisions, now

| # | Decision | Status |
|---|---|---|
| 1 | 7.1 sign-off | Open: #80 |
| 2, 3 | Returning-learner signal, Resume rule | **Decided 2026-12-08 (#228): (a) for both.** Returning means any recorded activity; Resume is the unfinished lesson with the newest activity, else the first incomplete. No new persistence. Built in #233 and #236 |
| 4, 5, 8 | Field Reference link, footer wording, 375 vs 360px | **Decided 2026-12-08 (#229): recommendations accepted.** No Field Reference link in the hero (header nav and footer); footer reads "Noir Forge: A Solara Radio project" and repeats the nav; screenshots stay at 360px, with axe and reflow also at 375px. Built in #252 |
| 6 | Hero art and fallbacks | Mission art merged (#220–#223). Hero mobile image: **decided 2026-12-08 (#224): option 2**, the owner recomposed it at 4:3; served below 768px in #253. Fallbacks: decided in #225 (redraw). Re-encoding the 500 KB desktop hero to a budget is a build task in #74 |
| 7 | Phase 4 merge order | **Done:** Phases 4–6 merged into `phase_7/7.0` (#216) |
| 9 | Nav destinations | **Done:** #72 closed |
| new | Bounty teaser and Expeditions placement | **Decided 2026-12-08 (#227): recommendation accepted.** Bounty beside Mission Control from 1024px (below it on smaller screens), secondary button; Expeditions after the trail. Built in #255 |
| new | Content width: 1152px or the freeze's 1440px | **Decided 2026-12-08 (#235): keep 1152px** (`max-w-6xl`) for the header, hero, catalog and footer, so they line up with each other and with every other page. The freeze's 1440px is a maximum. No code change: #236 and #252 already use 1152px |
