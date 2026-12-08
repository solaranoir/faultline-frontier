# 7.3 architecture gate: Frontier Field Manuals (#96)

Gate A for sub-phase 7.3, the lesson workspace. Recorded 2026-12-08 against `phase_7/7.0` at `bf67a72` (the art PRs #220–#223 merged). It audits what the mission workspace depends on, reconciles the kit's lesson audit with the live registry, and records the decisions and file ownership needed before build work. It changes no product code.

Sources: the [7.3 kit](phase3/README.md), [DESIGN-FREEZE](phase3/docs/DESIGN-FREEZE.md) (18 decisions), [COMPONENT-CONTRACTS](phase3/docs/COMPONENT-CONTRACTS.md), [lesson-audit.csv](phase3/docs/lesson-audit.csv), [presentation.ts](phase3/starter/presentation.ts), and the 7.2 gate ([phase2-gate.md](phase2-gate.md)).

**Status: ready, with open decisions.** Building 7.3 needs:
- 7.1 signed off (#80);
- 7.2 merged and signed off (#95), because the mission header reuses 7.2's artwork resolver;
- nothing further from the owner: #237 (tabs and the lab), #238 (presentation metadata) and #239 (syntax highlighting) were all decided on 2026-12-08.

## P3-01-01 Tokens and art

| Dependency | State |
|---|---|
| 7.1 tokens, fonts, both themes, primitives (`Panel`, `Button`, `Chip`, `ProgressBar`, `Breadcrumb`, `Callout`, `CodeBlock`, `Icon`) | Merged into `phase_7/7.0`. Sign-off open on #80 |
| 7.2 artwork resolver (`resolveArtwork`, `LessonArtwork`) for the compact mission header | In review: #232, stacked on #231 (the art PRs #220–#223 are merged) |
| Mission art | All 34 lessons approved and merged (#220–#223). Each has a 600×800 `mission` image for the header, and a `thumbnail` |
| Status rule (`completionStatus`, `MissionStatus`) for the debrief | In review: #233 and #234 |

The mission header (#86) should take `LessonArtwork` and `MissionStatus` from 7.2 rather than re-implementing them.

## P3-01-02 Registry reconciliation

The kit's `lesson-audit.csv` against `learningPath`:

- **Lessons:** 34 in both, in the **same order**.
- **Block counts:** all 34 match the parsed schemas. The kit's regex counts were right.
- **Activities:** two differences. `to-thread` and `context-vars` have **gained a challenge** since the kit was made. Three modules also have an optional **warm-up** challenge (#158) that doesn't count toward completion: `duplicate-writes`, `distributed-systems-failure-recovery-01` and `deadlines-and-concurrency`.
- **Labs:** five lessons have a Phase 4.3 **Fault Injection Lab** (`/lessons/:slug/lab`). The freeze's four tabs don't include it, so **#237 decided (2026-12-08) to add a fifth tab, "Fault Injection Lab"**, shown only where a lab exists and not counted toward completion.
- **Block types:** only three exist: `text`, `code` and `callout`. Code is **205 Python and 2 SQL** blocks.

### Activity matrix

Blocks are shown as total (text/code/callout). "Warm-up" marks an optional challenge.

| # | Lesson | Min | Simulation | Lab | Quiz | Challenge | Blocks | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | `circuit-breaker-recovery` | 15 | ✓ | – | ✓ | ✓ | 3 (1/1/1) |  |
| 2 | `graceful-degradation` | 20 | ✓ | – | ✓ | – | 7 (3/2/2) |  |
| 3 | `duplicate-writes` | 25 | ✓ | – | ✓ | warm-up | 7 (3/2/2) | challenge added since the kit |
| 4 | `taskgroup` | 20 | ✓ | – | ✓ | – | 7 (3/2/2) |  |
| 5 | `to-thread` | 20 | ✓ | – | ✓ | ✓ | 7 (3/2/2) | challenge added since the kit |
| 6 | `context-vars` | 20 | ✓ | – | ✓ | ✓ | 6 (3/1/2) | challenge added since the kit |
| 7 | `distributed-systems-failure-recovery-01` | 55 | ✓ | – | ✓ | warm-up | 8 (3/2/3) | challenge added since the kit |
| 8 | `deadlines-and-concurrency` | 50 | ✓ | – | ✓ | warm-up | 22 (9/6/7) | challenge added since the kit |
| 9 | `backpressure-and-failures` | 55 | ✓ | – | ✓ | – | 21 (9/8/4) |  |
| 10 | `service-boundaries` | 55 | ✓ | – | ✓ | – | 20 (9/8/3) |  |
| 11 | `outbox-and-replay-safety` | 55 | ✓ | – | ✓ | – | 22 (9/8/5) |  |
| 12 | `sagas-and-clock-skew` | 55 | ✓ | – | ✓ | – | 21 (9/9/3) |  |
| 13 | `replication-and-quorums` | 60 | ✓ | – | ✓ | – | 19 (9/7/3) |  |
| 14 | `data-distribution-and-repair` | 55 | ✓ | – | ✓ | – | 20 (9/7/4) |  |
| 15 | `testing-assumptions` | 55 | ✓ | – | ✓ | – | 20 (9/7/4) |  |
| 16 | `poison-messages-and-shedding` | 55 | ✓ | – | ✓ | – | 20 (9/7/4) |  |
| 17 | `retries-and-shutdown` | 55 | ✓ | – | ✓ | – | 19 (9/7/3) |  |
| 18 | `tail-latency-and-isolation` | 55 | ✓ | – | ✓ | – | 20 (9/7/4) |  |
| 19 | `controlling-downstream-work` | 55 | ✓ | – | ✓ | – | 19 (9/7/3) |  |
| 20 | `recovery-stampede` | 70 | ✓ | – | ✓ | ✓ | 26 (13/9/4) |  |
| 21 | `last-item` | 70 | ✓ | ✓ | ✓ | ✓ | 27 (13/11/3) |  |
| 22 | `expiring-claim` | 65 | ✓ | ✓ | ✓ | ✓ | 23 (12/9/2) |  |
| 23 | `what-happened-vs-known` | 45 | ✓ | – | ✓ | – | 18 (9/6/3) |  |
| 24 | `vanishing-checkpoint` | 60 | ✓ | ✓ | ✓ | ✓ | 26 (13/10/3) |  |
| 25 | `cache-creek` | 60 | ✓ | ✓ | ✓ | ✓ | 25 (13/9/3) |  |
| 26 | `overloaded-outpost` | 60 | ✓ | ✓ | ✓ | ✓ | 28 (14/11/3) |  |
| 27 | `noisy-neighbor` | 50 | ✓ | – | ✓ | ✓ | 19 (10/7/2) |  |
| 28 | `adaptive-limits` | 50 | ✓ | – | ✓ | ✓ | 17 (9/5/3) |  |
| 29 | `phantom-commit` | 30 | ✓ | – | ✓ | ✓ | 13 (7/3/3) |  |
| 30 | `out-of-order` | 40 | ✓ | – | ✓ | ✓ | 16 (8/5/3) |  |
| 31 | `snapshot-smuggler` | 40 | ✓ | – | ✓ | ✓ | 18 (9/6/3) |  |
| 32 | `green-dashboard` | 40 | ✓ | – | ✓ | ✓ | 16 (8/5/3) |  |
| 33 | `two-version-frontier` | 40 | ✓ | – | ✓ | ✓ | 15 (8/5/2) |  |
| 34 | `stale-marshal` | 30 | ✓ | – | ✓ | ✓ | 14 (7/6/1) |  |

## P3-01-03 Routes and activity state

| Route | Page | State that lives only in the component |
|---|---|---|
| `/lessons/:slug` | `LessonPage` | none (completion is in progress storage) |
| `/lessons/:slug/simulation` | `SimulationPage` | the simulation run; completion is saved on finish |
| `/lessons/:slug/lab` | `LabPage` | the lab run; completed runs are saved as `labRuns` |
| `/lessons/:slug/quiz` | `QuizPage` | selected answers before submit; attempts are saved on submit |
| `/lessons/:slug/challenge` | `ChallengePage` | none lost: the editor draft persists in `localStorage` per challenge |

Switching activities today unmounts the page, so unsubmitted quiz answers and an unfinished simulation run reset. **Tabs are links between these routes (decided in #237, 2026-12-08), which keeps that behaviour exactly**, and keep deep links, titles, the breadcrumb and every Playwright journey. In-page panels would change URLs and need the state to be kept mounted or lifted.

## P3-01-04 Progress and persistence

- **Completion:** `getLessonCompletion` counts the lesson, then the simulation, quiz and challenge if present. Optional warm-ups don't count, and labs never do. #65 (challenge results count) is **closed and merged**, so there's no overlap left to resolve. The debrief (#99) uses this rule as it is.
- **Restore reading position (freeze 18, "if supported"):** **not supported.** No storage records scroll position or the last section read, and the freeze forbids new persistence architecture, so **the feature is skipped**. Opening a lesson starts at the top, or at a `#section` anchor when the URL has one, which is free with the anchors from #238.
- **No new keys.** The keys used today are `progress:v1`, `theme`, `bounty-ledger:v1`, `sync:v1`, challenge drafts and expedition drafts. 7.3 adds none.

## P3-01-05 Baseline

- **Visual:** the 120 baselines in `e2e/__screenshots__/` from #80 cover the lesson, simulation, challenge, quiz states and callouts and code at four widths in both themes. 7.3 is expected to change the `lesson-*`, `simulation-*`, `challenge-*`, `quiz-*`, `callout-*` and `code-*` baselines, each regenerated with owner approval. Home, Bounty Board, Marshal's Log and expedition must stay the same.
- **Behaviour:** Vitest, plus Playwright's learner journeys, which open every lesson, run its simulation and pass its quiz. Those journeys are the main guard that 7.3 preserves behaviour.

## P3-01-06 Contracts and ownership

**Presentation metadata (decided in #238, 2026-12-08: option B).** An optional registry keyed by slug in `src/content/presentation.ts`, kept apart from lesson content. The lesson schema and lesson files don't change.
- **Placement:** each section or diagram entry names a `blockIndex` **and** `blockStart`, the opening words of that block, for example `"1. Consistent hashing"`. Blocks have no ids, and a lesson edit that inserts a block would otherwise shift every later entry without any error.
- **Guard:** a Vitest test checks every entry: the slug exists, the index is in range, the block at that index starts with `blockStart`, ids are kebab-case and unique, and diagram ids exist in `src/content/diagrams.ts`. A lesson edit that moves content fails CI and names the entry to fix.
- **At runtime,** an entry that doesn't match is dropped (with a warning in development) and the lesson renders exactly as today. Invalid metadata never hides content.
- **Diagrams** reference `lessonDiagrams` ids (React components). Static image assets aren't needed.
- **Anchors:** once published, an anchor id never changes. Without an entry, a lesson gets automatic anchors from its numbered section openers ("1. Title."), which 27 of the 34 lessons use. Lessons have no Markdown headings.
- **Not chosen:** block-number-only placement (A), because positions drift silently; and changing the lesson format (C), because all 34 lesson files and the #34 pipeline would change. Revisit C if lessons start being restructured often.

**Syntax highlighting:** 205 of 207 code blocks are Python. **Decided in #239 (2026-12-08): a small in-house highlighter for Python and SQL**, with no new dependency. It covers keywords, strings, comments, numbers, decorators and builtins, coloured with semantic tokens in both themes, and renders anything it doesn't recognise as plain text.

**Ownership.** One agent works ticket by ticket. A PR touches only its own files, and shared files (`LearningRoutes.tsx`, `registry.ts`, schemas) change only with owner approval.

| Workstream | Ticket | Owns |
|---|---|---|
| Layout | #86 | `src/components/workspace/` (new): `MissionWorkspace`, `MissionHeader`, `ActivityTabs`, `FieldIndex` |
| Content | #97 | `src/components/manual/` (new): the block renderer, code (highlighting, copy, annotations, comparisons), definitions, callouts; `src/content/presentation.ts` (contract decided in #238) |
| Diagrams | #85 | `src/components/diagrams/` (new) and static SVGs under `src/assets/diagrams/` |
| Activities | #98 | Wrappers around the existing `SimulationPage`, `QuizPage` and `ChallengePage` players. Grading and players are unchanged |
| Continuity | #99 | the recommended sequence, previous and next, and the debrief, built from the 7.2 selectors |
| QA | #100 | `e2e/` additions and the 7.3 baselines (with approval) |

**Pilots (Gate C):**
1. `circuit-breaker-recovery`, which has every counted activity;
2. `duplicate-writes`, which has only a warm-up challenge;
3. `adaptive-limits`, a long advanced lesson (50 min).

**Build order:** #86 → #97 → #85 → #98 → #99 → #100.

## Open decisions

| Ticket | Decision |
|---|---|
| #80 | 7.1 sign-off |
| #95 | 7.2 sign-off |
| #237 | Tabs as route links or panels, and where the Fault Injection Lab goes: **decided 2026-12-08: route links with `aria-current="page"`; the lab is a fifth tab where it exists** |
| #238 | The presentation-metadata contract: **decided 2026-12-08, option B** (registry with `blockIndex` + `blockStart` check; no schema change) |
| #239 | Syntax highlighting: in-house, Monaco or a new dependency: **decided 2026-12-08, in-house (Python and SQL), no new dependency** |
