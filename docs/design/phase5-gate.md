# 7.5 architecture gate: Frontier Territories (#108)

Gate A for sub-phase 7.5, the Frontier Atlas. The early audit (2026-12-08, against `phase_7/7.0` at `bf67a72`) was re-run on 2026-12-14 against `phase_7a/7a.0` at `a56538d`, after 7.4 was signed off (#107, #347). It changes no product code.

Sources:
- the [7.5 kit](phase5/README.md);
- [DESIGN-FREEZE](phase5/docs/DESIGN-FREEZE.md), [ARCHITECTURE](phase5/docs/ARCHITECTURE.md), [WORKSPACE](phase5/docs/WORKSPACE.md) and [ORCHESTRATION](phase5/docs/ORCHESTRATION.md);
- the kit's data: [lesson-territory-inventory.csv](phase5/docs/lesson-territory-inventory.csv), [pilot-inventory.csv](phase5/docs/pilot-inventory.csv), [expeditions/candidates.json](phase5/expeditions/candidates.json) and [cartography-manifest.json](phase5/assets/cartography-manifest.json);
- the 7.4 gate and release ([phase4-gate.md](phase4-gate.md), [phase4-qa.md](phase4-qa.md)).

**Status:** audit complete. **Contracts approved** (#348, owner, 2026-12-14): all six decisions below, as recommended. Gate B can start.

## Decided earlier

1. **Name clash, #244 (owner, 2026-12-08).** 7.5's five curated paths are called **Atlas Routes**, at `/atlas/routes` and `/atlas/routes/:routeId`. *Expedition* keeps meaning the Phase 6 Frontier Expeditions at `/expeditions/:slug`. Read the kit's "expedition" as "route" in code, copy and URLs: `routeId`, and *Surviving the Cascade* as a route.
2. **One territory per lesson, #241 (owner, 2026-12-08).** The merged 7.2 art families govern. The kit's inventory is superseded for the nine lessons where they disagree.

## P5-01-01 Routes and shell

| Area | State at `a56538d` |
|---|---|
| Routes (`LearningRoutes.tsx`) | `/`, `/reference`, `/bounties`, `/log`, `/expeditions/:slug`, `/lessons/:slug` with `/simulation`, `/lab`, `/quiz` and `/challenge` (an unknown activity falls back to the Field Manual), and the catch-all not-found. `/atlas` collides with nothing. |
| Header and footer navigation | `NAV_ITEMS`: Trail, Bounty Board, Marshal's Log, Field Reference. A new item goes in one list, and the header and footer both read it. |
| Shell | `PageMain`, `Breadcrumb`, `MissionWorkspace`, ff-* tokens; Midnight Watch and High Noon themes. |
| Lessons | 34, unchanged since the kit's snapshot (no lesson added since 2026-12-04). |
| Labs | 11 shipped (7.4): the five originals and the six pilots. |
| Concepts | 24 draft concepts with ids like `C-BR-01`, in `src/content/concepts.ts` (ADR 0004 §5, #164). `concept-map.ts` maps every quiz question, challenge test and lab goal to them. |
| Packages | React 19.3, Zod 4.6, Vite 8. The atlas needs no new dependency: authored SVG and deterministic layout, with no force simulation (freeze 18). |
| Release gating | `main` shows only the first four lessons as ready (#303, `src/content/release.ts`), but `phase_7a/7a.0` doesn't have that change yet. See decision 6. |

## P5-01-02 Baseline

At `a56538d` (from the 7.4 release run, `phase4-qa.md`):
- vitest: 98 files, 1950 tests;
- Playwright: 1491 passed in four projects;
- visual: 136 baselines (360, 768, 1024 and 1440 px, both themes).

The atlas adds routes, so every existing baseline must still pass unchanged. 7.5 adds `atlas-*` baselines at Gate C.

## P5-01-03 Lessons and territories

All 34 lessons resolve. The 25 lesson references in the five candidate routes all resolve to real `lesson.id`s. The graph keys missions by **slug**, because routes use it, and keeps `lesson.id` only as the cross-check.

One territory per lesson, from the art families (#241):

| Territory | Lessons | Lessons, with their lab |
|---|---|---|
| Breaker Ridge (`breaker-ridge`) | 11 | `adaptive-limits`, `backpressure-and-failures`, `cache-creek` (lab `cache-creek-lab`), `circuit-breaker-recovery`, `controlling-downstream-work`, `distributed-systems-failure-recovery-01`, `graceful-degradation`, `noisy-neighbor`, `recovery-stampede` (lab `half-open-stampede`), `retries-and-shutdown` (lab `retry-stampede`), `tail-latency-and-isolation` |
| Phantom Flats (`phantom-flats`) | 10 | `data-distribution-and-repair`, `duplicate-writes` (lab `phantom-post`), `last-item` (lab `last-item-lab`), `outbox-and-replay-safety`, `phantom-commit`, `replication-and-quorums`, `sagas-and-clock-skew`, `service-boundaries`, `snapshot-smuggler`, `two-version-frontier` |
| Signal Basin (`signal-basin`) | 5 | `out-of-order`, `overloaded-outpost` (lab `overloaded-outpost-lab`), `poison-messages-and-shedding` (lab `poisoned-dispatch`), `vanishing-checkpoint` (lab `checkpoint-paradox-lab`), `what-happened-vs-known` |
| Deadlock Canyon (`deadlock-canyon`) | 3 | `deadlines-and-concurrency`, `expiring-claim` (lab `lease-expiration-lab`), `stale-marshal` |
| The Forge (`the-forge`) | 3 | `context-vars`, `taskgroup` (lab `posse-stays-together`), `to-thread` |
| The Last Outpost (`the-last-outpost`) | 2 | `green-dashboard` (lab `silent-outpost`), `testing-assumptions` |

**Territory ids (decision 1).** The art manifest spells two territories `forge` and `last-outpost`. Two other sources spell them `the-forge` and `the-last-outpost`: `concepts.ts`, and the 7.5 kit's own `cartography-manifest.json`. The early audit proposed the art manifest's spelling. With the cartography manifest also in view, this gate proposed **`the-forge` and `the-last-outpost`** (approved in #348). That matches the atlas's own assets and the concept ids already in use. The art manifest's family names stay as they are (they name art files), mapped to territory ids in one place.

## P5-01-04 Lab availability

Every lab the candidate routes name has now shipped (7.4):

| Route | Supplementary lab | Shipped |
|---|---|---|
| Surviving the Cascade | `half-open-stampede` (on `recovery-stampede`) | yes |
| The Integrity Trail | `phantom-post` (on `duplicate-writes`) | yes |
| The Concurrent Frontier | `posse-stays-together` (on `taskgroup`) | yes |
| Signals in the Dark | `silent-outpost` (on `green-dashboard`, the Incident Drill) | yes |
| The Reliability Engineer's Trail | `phantom-post` (on `duplicate-writes`) | yes |

The kit's rule still holds for anything added later: never link a lab that isn't in `labsByLesson`. Graph validation enforces it.

**Route membership.** Every candidate route crosses territories, as the kit requires. Two notes for the editorial review (P5-03-09):
- `retries-and-shutdown` appears in three routes and `green-dashboard` in four.
- The Reliability Engineer's Trail repeats The Integrity Trail's lab.

## P5-01-05 Graph and placement contracts (approved, #348)

As in [ARCHITECTURE](phase5/docs/ARCHITECTURE.md), with this repository's ids:
- **Nodes:** a discriminated union of `concept` (reuses the `C-xx-nn` ids in `concepts.ts`, never a second set), `mission` (a lesson slug) and `lab` (a lab id from `labsByLesson`). Each node has exactly one reference and one primary territory. Secondary links are edges, not duplicate nodes.
- **Edges:** six types:
  - `recommended-prerequisite` and `extends`, both directional, foundation to advanced;
  - `related` and `contrasts`, both symmetric (stored once, canonical order);
  - `mitigates`, technique to failure mode;
  - `applied-in`, concept to mission or lab.

  Each edge carries an explanation and at least one verified lesson slug as evidence. Validation rejects self-loops, dangling ids, duplicate or equivalent edges and prerequisite cycles. Ordinary cycles are allowed. A reviewer checks meaning, not just existence.
- **Placements:** separate from the graph. Each has a normalised position in [0, 1] and a map id, node id, anchor and minimum detail level. Overview anchors come from `cartography-manifest.json`. Territory placements are authored and reviewed for collisions, and never inferred from graph layout.
- **Routes:** ordered, unique, non-empty required mission slugs crossing at least two territories; optional shipped labs; a rationale. Candidate data is published only after reconciliation.
- **Budgets:** network views of at most 40 nodes and 80 edges at depth 2 or less, with truncation shown and a full text list. The atlas's initial compressed payload is at most 750 KB.

## P5-01-06 Progress adapter (approved, #348)

- **Read-only.** The atlas reads progress through selectors and never writes it. Opening the atlas, selecting or following a route records nothing.
- **Mission status** comes from the existing `completionStatus`: `not-started`, `in-progress`, or `cleared`, shown as completed.
- **Route progress** counts required missions only, each lesson once. Supplementary labs are shown separately and never count (freeze 21). Lab history comes from `labRuns` and is optional.
- **Territory progress** counts unique missions. An empty territory shows no count, never 0%.
- **Unknown is not zero (decision 3).** Today `loadProgress` returns empty progress when storage is missing, unreadable or invalid, so "unknown" and "nothing done" look the same. Approved: Gate B adds a load status to the progress provider (`loaded` or `unavailable`), and the atlas shows "Progress unavailable" instead of counts when it's `unavailable`. It's a small, additive change, and nothing else changes behaviour.
- **No scoring:** no competency, mastery or recommendation score is derived (freeze 24).

## P5-01-07 Routes and URL state (approved, #348)

| Route | Shows |
|---|---|
| `/atlas` | Overview, six territories |
| `/atlas/territories/:territoryId` | One territory: missions, labs, inspector |
| `/atlas/network?focus=:nodeId&depth=1` | Engineering Network around a node (`depth` 1 or 2) |
| `/atlas/routes` | The five Atlas Routes |
| `/atlas/routes/:routeId` | One route: required missions, labs, progress, Trail Guide |
| `/atlas/directory` | The equivalent searchable directory (`?q=`, `?territory=`, `?kind=`) |

- Selection and filters live in the URL, and the viewport (pan and zoom) stays local. Back and forward restore the selection.
- An invalid id shows a recoverable not-found with a link to the directory.
- Links into content use the existing route builders (`getLessonPath`), so **no existing route changes**. Phase 6 expeditions may appear as a separate layer linking to `/expeditions/:slug`.
- **Navigation (decision 4):** "Atlas" joins `NAV_ITEMS` after Trail.

## P5-01-08 Ownership and integration gates

| Workstream | Ticket | Owns |
|---|---|---|
| Architecture | #108 | this gate, shared contracts |
| Cartography | #109 | `cartography-manifest.json` as canonical, six territory maps, landmarks, trail layers, SVG budget |
| Curriculum graph | #88 | `src/content/atlas/` (new): schemas, concept and edge registry, placements, routes data, validation |
| Atlas interaction | #89 | `src/components/atlas/` map renderer, pan and zoom, keyboard, URL state, filters, route overlay |
| Territory and directory | #110 | territory route, destination inspector, Frontier Directory |
| Engineering Network | #111 | network traversal, deterministic layout, relationship list |
| Atlas Routes and Trail Guide | #112 | route pages, the Trail Guide's deterministic priority rules |
| Quality | #113 | `e2e/atlas-*`, `atlas-*` visual baselines, the release report |

Shared files changed only with the owner's agreement: `LearningRoutes.tsx`, `nav-items.ts` and the progress provider (decision 3).

The integration gates follow the kit's order:
- A: this audit;
- B: canonical assets and a validated graph with reviewed evidence;
- C: the vertical slice, Breaker Ridge plus *Surviving the Cascade*, with directory parity;
- D: the other territories, the network, all five routes and the Trail Guide;
- E: release (#113).

## Decisions (#348, approved 2026-12-14)

1. Canonical territory ids `the-forge` and `the-last-outpost`, with the art manifest mapped to them.
2. The graph, placement and route contracts above.
3. The progress adapter, including a `loaded` or `unavailable` status added to the progress provider at Gate B.
4. The `/atlas` routes above, and "Atlas" in the navigation after Trail.
5. The five candidate routes and their labs as the kit proposes them, published after the editorial review in #88.
6. Release gating: when `main` (with #303) is next synced into `phase_7a/7a.0`, the atlas shows not-ready lessons as the trail does (shaded, not linked).

## Decisions log

| Ticket | Decision |
|---|---|
| #241 | One territory per lesson: **decided 2026-12-08, art families govern** |
| #244 | 7.5's "expeditions" become **Atlas Routes** (decided 2026-12-08) |
| #348 | Territory ids, graph, progress adapter, routes and navigation, the five Atlas Routes, release gating: **approved 2026-12-14** |
