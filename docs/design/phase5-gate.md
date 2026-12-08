# 7.5 architecture gate: Frontier Territories (#108). Early audit

An **early** Gate A audit for sub-phase 7.5, the Frontier Atlas. Recorded 2026-12-08 against `phase_7/7.0` at `bf67a72`. 7.5 formally starts after 7.4 is signed off (#107). This early pass reconciles what can be checked now, so conflicts surface before 7.3 and 7.4 build on them. **Re-run P5-01-01, -02 and -04 after 7.4 merges.** It changes no product code.

Sources: the [7.5 kit](phase5/README.md), [DESIGN-FREEZE](phase5/docs/DESIGN-FREEZE.md), [ARCHITECTURE](phase5/docs/ARCHITECTURE.md), [lesson-territory-inventory.csv](phase5/docs/lesson-territory-inventory.csv), [expeditions/candidates.json](phase5/expeditions/candidates.json), and the 7.4 gate ([phase4-gate.md](phase4-gate.md)).

## Found early

1. **A name clash (#244).** Phase 6 shipped *Frontier Expeditions*, the graded capstones at `/expeditions/:slug`. The 7.5 kit calls its five curated reading paths "expeditions" too, at `/atlas/expeditions/:id`. **Decided (owner, 2026-12-08): 7.5's paths are called Atlas Routes**; "Expedition" keeps meaning the Phase 6 capstones.
2. **Territories disagree on 9 of 34 lessons (#241).** The 7.5 inventory, the 7.4 pilots and the merged 7.2 art families don't agree. **Decided (owner, 2026-12-08): the merged art families govern all nine**, so the Atlas uses the art territories and Breaker Ridge is the largest territory (11 lessons). The kit's `lesson-territory-inventory.csv` is superseded for these nine; use the art families as the source.
3. **Territory ids are spelled two ways in code.** `src/content/concepts.ts` uses `the-last-outpost` and `the-forge`; the art manifest uses `last-outpost` and `forge`. The 7.5 graph needs **one canonical id per territory**. The proposal is the manifest's ids (`last-outpost`, `forge`), with `concepts.ts` mapped to them. Display names keep "The" where the copy uses it.
4. **A concept taxonomy already exists.** `src/content/concepts.ts` holds 24 draft concepts with ids like `C-BR-01` (ADR 0004 §5, #164), and `concept-map.ts` maps every quiz question, challenge test and lab goal to them. The Atlas graph's **concept nodes must reuse these ids**, not define a second set.

## P5-01-03 Lesson ids

- The registry has 34 lessons, and the 7.5 inventory has 34 rows with the **same slugs**. No lesson has been added since the kit's snapshot.
- All **25 lesson references** in the five candidate paths resolve to real lesson ids (`lesson.id`, for example `lesson-retries-and-shutdown-01`).
- The graph should key missions by **slug** (what routes use) and keep `lesson.id` only as the cross-check the kit used.

## P5-01-04 Lab availability (provisional, re-check after 7.4)

| Candidate path | Supplementary lab in the kit | Shipped today? |
|---|---|---|
| Surviving the Cascade | `half-open-stampede` | No: it's a 7.4 pilot |
| The Integrity Trail | `phantom-post` | No: it's a 7.4 pilot |
| The Concurrent Frontier | `posse-stays-together` | No: it's a 7.4 pilot |
| Signals in the Dark | `silent-outpost` | No: it's a 7.4 pilot |
| The Reliability Engineer's Trail | `phantom-post` | No: it's a 7.4 pilot |

**No candidate lab ships today.** The kit's rule applies: **never link a candidate-only lab**. The five existing labs (`overloaded-outpost-lab`, `lease-expiration-lab`, `checkpoint-paradox-lab`, `cache-creek-lab`, `last-item-lab`) could serve as supplementary labs where they fit, but that's an editorial choice for the real gate.

## P5-01-07 Routes (provisional)

- `/atlas` and its children don't collide with any existing route. Today's routes are `/`, `/reference`, `/bounties`, `/log`, `/lessons/:slug` (plus `/simulation`, `/lab`, `/quiz`, `/challenge`), `/expeditions/:slug`, and the catch-all.
- As decided in #244, the kit's `/atlas/expeditions` and `/atlas/expeditions/:id` become `/atlas/routes` and `/atlas/routes/:routeId`. The Atlas may show Phase 6 expeditions as a separate layer that links to `/expeditions/:slug`.
- Every existing lesson, lab and expedition route stays unchanged.
- **The header nav** gains "Atlas" in 7.5 (planned in #72).

## Still to do at the real gate (after 7.4)

- **P5-01-01 and -02:** the route and shell audit, and baseline screenshots, against the 7.4-merged app.
- **P5-01-04:** labs actually shipped by 7.4.
- **P5-01-05 and -06:** approve the graph and placement contracts, and the progress adapter. The kit's drafts are in `phase5/docs/ARCHITECTURE.md`. Unknown progress is not zero.
- **P5-01-08:** ownership and integration gates. Gate C is Breaker Ridge plus *Surviving the Cascade*, or its renamed Route.

## Open decisions

| Ticket | Decision |
|---|---|
| #241 | One territory per lesson (9 conflicts): **decided 2026-12-08, art families govern** |
| #244 | 7.5's "expeditions" clash with Phase 6's Frontier Expeditions: **decided 2026-12-08, Atlas Routes** |
