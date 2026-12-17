# 7.5 Frontier Territories: QA and release report (#113)

This is Gate E for the Frontier Territories. It covers the stack #356 → #357 → #358 → #360 → #361 → #362 plus this PR, measured at the top of the stack before any of them merged (2026-12-14). All six have since merged into `phase_7a/7a.0` (2026-12-15).

It maps every row of the kit's release acceptance (`docs/design/phase5/testing/ACCEPTANCE.md`) and every QA task, P5-08-01 to P5-08-12, to its evidence. Where there is no evidence, the row says so: **no row claims a pass it can't show**.

## Release status: signed off (2026-12-15)

The owner's two decisions are made. Neither was a defect found in testing.

| Item | Decision |
|---|---|
| Concept definitions, editorial edges and route wording | **Approved** (#350). `ATLAS_REVIEW_STATUS` is `approved`, so the "Draft routes" notice is gone |
| Manual screen reader pass | **Skipped for the 7.5 release** (#363). It moves to the end-of-Phase-7 session in #254, with the atlas checklist added |

Release gating (#303, lessons that aren't ready yet) reaches the atlas at the next main sync. The Trail Guide already takes an `isAvailable` hook for it.

## Commands, versions and outcomes (P5-08-12)

Versions:
- Node 22.23.4
- Vite 8.3.8
- Vitest 5.1.0
- Playwright 1.65.2
- React 19.3.1

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | pass |
| Types | `npx tsc -b` | pass |
| Unit | `npx vitest run --maxWorkers=2` | 106 files, 2107 tests passed |
| Build | `npx vite build` | pass |
| End to end | `npx playwright test --workers=2` (desktop, mobile, desktop-midnight, mobile-midnight) | 1546 passed, 314 skipped (by design: per-project skips and the opt-in specs); then `atlas-journey.spec.ts` with the width checks: 23 passed, 7 skipped by project |
| Web image | `docker build -f deploy/web/Dockerfile --target build .` | pass (fixed on #358: the allow-list now includes `docs/design/phase5/assets`) |
| Visual | `sh e2e/visual-docker.sh` | **not run:** it waits for #359 |

**Not run locally:** the runner and learner log API suites, and the sandbox jobs. 7.5 changes none of their code, and CI runs them on every PR.

## Gate A: baseline

| Row | Evidence |
|---|---|
| Existing tests and routes recorded | The table above, and the 7.4 report (`docs/design/phase4-qa.md`), which was the baseline. Every pre-7.5 route is unchanged. The atlas adds only `/atlas/*` routes (`LearningRoutes.tsx`), which are lazy. |
| Registry and lab availability audited | `registry-baseline.test.ts` is unchanged by 7.5: no module, activity, quiz key or step count moved. `atlas.test.ts` "has one node per lesson, lab and concept" and "is valid against the lesson, lab and concept registries". |

## Gate B: data

| Row | Task | Evidence |
|---|---|---|
| Schema: rejects invalid discriminants, missing references, duplicate ids, invalid coordinates and missing evidence | P5-08-01 | `graph.test.ts` "schemas" (unknown node kind, missing reference, extra field, unknown territory, edge without evidence, coordinates outside [0, 1], route with a repeated stop) and "validateGraph" (duplicate and mismatched ids, missing lesson, lab and concept references, evidence that isn't a lesson). |
| Graph: rejects self-edges, symmetric duplicates and prerequisite cycles; ordinary cycles traverse safely | P5-08-02, P5-08-03 | `graph.test.ts`: "rejects self-loops and dangling endpoints", "rejects duplicate edges, and symmetric pairs stored twice or out of order", "allows both directions of a directed relationship", "rejects a prerequisite cycle and names it", "allows cycles through other relationships", "findCycle handles a long chain without recursion", "canonicalEdge orders symmetric endpoints and leaves directed ones alone". `atlas.test.ts` "traverses the real graph's cycles … and stops at the depth". |
| Editorial: every published edge has reviewed evidence and an explanation; every mission is mapped once | | Evidence and explanation: `atlas.test.ts` "gives every edge an explanation and lesson evidence", and "cites, for each editorial concept pair, a lesson that teaches both concepts". Mapped once: "give every lesson exactly one territory" and `placements` "place every mission and lab once". **Reviewed:** approved by the owner on 2026-12-15 (#350). |
| Geography: six fixed anchors and landmarks; manifest snapshot and SVG ids stable | | `cartography.test.ts` "canonical manifest" locks the six territories' ids, regions, landmarks, colours and anchors. "shipped SVGs" covers: byte-for-byte rebuild, unique ids, no text, scripts or external references, layer order and ids, landmark footprints. |

## Gate C: navigation, progress and directory

| Row | Task | Evidence |
|---|---|---|
| Atlas → territory → destination → existing activity | P5-08-07 | `atlas-journey.spec.ts` "atlas → territory → destination → existing activity, and back restores each selection" (desktop and mobile). `atlas-data.test.ts` "link only to existing lesson and activity routes". |
| Back and forward | P5-08-07 | The same e2e test walks back three steps and forward one. `atlas-pages.test.tsx` "restores the selection with back and forward". |
| Invalid deep links recover | P5-08-07 | `atlas-journey.spec.ts` "an invalid deep link recovers" covers an unknown territory, destination, route and network focus. Each one shows its message and reaches the directory. |
| Duplicates count once | P5-08-05 | `atlas-data.test.ts` "counts each mission once, however often it appears", and route progress "counts required missions once each". In the browser: a mission with repeated passes reads "1 of 11 missions cleared". |
| Unknown and empty denominators aren't shown as zero | P5-08-05 | `progress-storage.test.ts`: unavailable when malformed or unreadable. `atlas-data.test.ts`: "treats unknown progress as unknown, never as zero", "shows no count for an empty denominator". Pages: "shows Progress unavailable, not zero", "hides the status filter and counts when progress can't be read", "makes no suggestion and shows no counts when progress can't be read". In the browser: the same, with broken storage. |
| Labs excluded | P5-08-06 | `atlas-data.test.ts` "never counts labs, even with lab runs"; route progress "never labs". The route page says "Labs never count toward a route's progress." |
| Every map destination is reachable by keyboard and search, with equivalent filters | P5-08-08 | `atlas-journey.spec.ts` "every map destination is in the directory": the six maps' markers add up to the directory's 45, and search finds a mission by its concept. `atlas-data.test.ts` "are the destinations the map places, so the map and the directory match". `atlas-pages.test.tsx` "filters the markers and the list together". |

## Gate D: network, routes and Trail Guide

| Row | Task | Evidence |
|---|---|---|
| Network: deterministic one and two hops | P5-08-02 | `network.test.ts` "gives the same one- and two-hop result for shuffled inputs", and "is deterministic and keeps every node inside the drawing". |
| Network: at most 40 nodes and 80 edges; truncation explained; full relationship list | P5-08-11 | `network.test.ts` "never exceeds 40 nodes or 80 edges, and says when it cut something" over every node at depth 2. Nine nodes exceed the budget at two hops (up to 41 nodes and 108 edges); they're cut nearest-first, with a note, and the page then lists every direct relationship in full. |
| Routes: five reviewed cross-territory sequences, unique required missions, labs don't change the denominator | | `atlas.test.ts` "Atlas Routes are the five candidates, valid against the graph" and "keep the kit's membership". `graph.test.ts` "validateRoutes" rejects one-territory routes, repeated stops and out-of-order prerequisites. Denominator: route progress tests. **Reviewed:** approved by the owner on 2026-12-15 (#350). |
| Trail Guide: stable order on shuffled inputs, unavailable and unknown excluded, reason shown | P5-08-04 | `trail-guide.test.ts`: "is stable for shuffled graph and lab inputs" (five scenarios, three seeds), "returns nothing when progress is unknown", "never suggests an unavailable lesson", "returns nothing when nothing is eligible", and one test per rule. The reason is shown on the page: "shows a route's stops … and the guide's next stop with its reason". |

## Gate E: accessibility, responsive, performance and regression

| Row | Task | Evidence |
|---|---|---|
| WCAG 2.2 AA (automated) | P5-08-08, P5-08-09 | `accessibility.spec.ts` runs axe (WCAG 2.0 to 2.2, A and AA) on nine atlas URLs: overview with a route, territory with a briefing, directory, network, routes and route. It runs in both themes on desktop and mobile, and checks for horizontal overflow. |
| Keyboard | P5-08-08 | `atlas-journey.spec.ts` "the map works by keyboard alone": zoom with `+`, pan with the arrows, and Tab to a marker, which is panned into view. Enter selects it. `atlas-pages.test.tsx` "zooms and pans by keyboard and buttons without changing the URL". |
| Screen reader alternatives | P5-08-08 | Each map has a text list of its markers: "switches to an equivalent list on small screens", "overlays an Atlas Route with numbered stops and a text equivalent". The network has its relationship list. **The manual screen reader pass is not done:** the owner moved it to the end-of-Phase-7 session in #254 (#363). |
| Focus and contrast | P5-08-09 | Axe colour contrast in both themes (above). A selected card uses a 2px accent border, not a tinted fill, after axe flagged the accent link on the tint in Midnight Watch. `cartography.test.ts` "legibility": boundaries and landmarks are at least 3:1 against every territory, and the outer edge is visible on both backgrounds. |
| Reduced motion | | `atlas-journey.spec.ts` "reduced motion: the map changes view without animating". |
| Touch targets | P5-08-10 | `atlas-journey.spec.ts` "touch": every marker is at least 44 by 44px, and a one-finger drag pans once zoomed, without navigating. |
| Responsive: 375, 768, 1024 and 1280px; both themes; no page overflow; full functionality | P5-08-10 | `atlas-journey.spec.ts` "no page overflow at {375, 768, 1024, 1280}px on any atlas page", across all six atlas pages. Both themes and the mobile project are covered by the axe run. Narrow screens use the Map/List switcher; from 1024px the inspector sits beside the list. |
| Performance: at most 750 KB compressed initial atlas assets | P5-08-11 | `atlas-journey.spec.ts` "the atlas's initial compressed payload stays under 750 KB" counts every response for `/atlas`, gzipped: **643 KB for the whole page**, under the 750 KB budget. Of that, about 30 KB is the atlas's own; the rest is the app's shared bundle and fonts, which every page loads. The margin is 107 KB: a large addition to the shared bundle would cross the budget on this page first. The atlas's own chunks from `vite build`, gzipped, are listed below. `cartography.test.ts` "keeps the atlas's art well under the 750 KB compressed budget". |
| Regression: catalog, lessons, quizzes, simulations, challenges, 7.4 labs and completion unchanged | P5-08-12 | The full Playwright run above, including `learner-journey.spec.ts`, `proving-grounds.spec.ts` and `failure-range.spec.ts`. The registry baseline is unchanged. The atlas only reads progress: `progress-storage.ts` gained a read status (#357) and writes nothing new. |

### Atlas chunks (`vite build`, gzipped)

| Chunk | Bytes |
|---|---|
| `atlas-master.svg` (overview art) | 16,919 |
| `destinations` | 9,420 |
| `NetworkPage` | 3,718 |
| `TerritoryPage` | 3,383 |
| `AtlasPage` | 3,119 |
| `RoutesPages` | 3,117 |
| `FrontierDirectoryPage` | 1,635 |
| `DirectoryFilterControls` | 1,285 |
| `AtlasStatus` | 953 |
| Route entry chunks | 222 |
| **Total** | **43,771** (about 43 KB) |

Each territory map loads its own art (the cartography test caps each at 15 KB) only when that territory opens. None of this is in the initial bundle for other pages.

## Found and fixed during QA

- The web image's allow-list left out `docs/design/phase5/assets`, so the container build failed. Fixed on #358 and merged up the stack.
- Gate C, D and E browser coverage was missing. Added `e2e/atlas-journey.spec.ts`.
- The atlas pages weren't in the visual spec. Added six shots and 48 baselines (approved on this PR), with the map and network shots anchored on the drawing.
- At 360px, "The Last Outpost" was cut off at the overview map's right edge. Edge territory names now shift inward, with an e2e test at 320 and 375px.

## Not done

- The manual screen reader pass, moved to #254 (#363).
- A flaky lab visual shot that predates 7.5 (#367). It doesn't affect the atlas.
- Mobile performance on a real device (the kit asks for "mobile measurements recorded"). There's no device on hand overnight. The payload figures above are what a mobile browser downloads.
