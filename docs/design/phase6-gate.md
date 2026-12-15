# 7.6 architecture gate: Field Passport (#114)

Gate A for sub-phase 7.6, the Field Passport. It was first recorded as an early audit on 2026-12-08 (`bf67a72`). This pass, on 2026-12-15, re-runs P6-01-01, -02 and -07 against the **top of the 7.5 stack** (#356 to #364, unmerged), so it sees everything 7.4 and 7.5 ship. It adds the tasks the early audit left open: P6-01-04 adapters, P6-01-08 DAG and P6-01-10 approval. It changes no product code.

**Approved by the owner on 2026-12-15 (#365, P6-01-10): all recommendations accepted.**

| # | Contract | Decision |
|---|---|---|
| 1 | Routes | `/passport`, `/passport/territories`, `/passport/competencies/:id`, `/passport/qualifications/:id`, `/passport/seals`, `/passport/evidence/:id` and `/passport/exports`, all lazy. "Passport" goes in the header after Atlas |
| 2 | Evidence | Derived from progress through read-only adapters, never copied |
| 3 | Storage | Award records in `localStorage` key `faultline-frontier:passport:v1`, with its own budget; no IndexedDB yet; not synced for now |
| 4 | Seals | **Route seals** for Atlas Routes, at `/passport/seals`. Phase 6 expedition runs stay capstone evidence (#120) |
| 5 | Competency DAG | Empty in v1; the validator still rejects cycles |
| 6 | Digest | SHA-256 over canonical JSON (sorted keys, no whitespace, UTF-8), excluding `status`, `reviewedAt`, `reviewedBy` and `publishedAt`. Published definitions are immutable |
| 7 | Budgets | The passport's own chunks and art total at most **60 KB gzipped**, and the whole page stays under 750 KB. The other kit budgets apply as written |
| 8 | Gate C slice | Q-BR-001 shows **insufficient evidence** until #116 settles C-BR-02's practical evidence. No weaker substitute |

Sources: the [7.6 kit](phase6/README.md), [DESIGN-FREEZE](phase6/docs/DESIGN-FREEZE.md), [ARCHITECTURE](phase6/docs/ARCHITECTURE.md), [REQUIREMENT-EVALUATOR](phase6/docs/REQUIREMENT-EVALUATOR.md), [evidence-source-audit.csv](phase6/docs/evidence-source-audit.csv), [competency-inventory.csv](phase6/docs/competency-inventory.csv), [qualifications](phase6/qualifications/), [ADR 0004](../adr/0004-marshals-log.md) (the Marshal's Log), and the 7.5 gate and QA ([phase5-gate.md](phase5-gate.md), `phase5-qa.md` on #364).

## Start from ADR 0004

Roadmap Phase 5 (the Marshal's Log, released in #210) already built and decided much of what 7.6 assumes. 7.6 builds on it rather than re-deciding:

| 7.6 kit assumption | Already settled |
|---|---|
| Local-first, no backend, no accounts | **Local-first with optional sync** to PostgreSQL through `services/log` (ADR 0004 §2). It needs no account: an anonymous learner key and recovery code (§3). The app works fully offline. 7.6 adds no server features |
| Competency taxonomy (24 competencies) | Adopted as a **draft** in `src/content/concepts.ts` (§5, #164). Ids are stable (`C-BR-01` …). #116 reviews titles and groupings, not ids |
| Item-level evidence | **Attempt detail** (§4, #165): per-question answers and per-test outcomes. **`concept-map.ts`** maps every quiz item, challenge test and lab goal to concepts, and a test keeps it complete |
| Mastery | **States, not scores** (§6, #167). Endorsements should derive from these states |
| Evidence ledger in IndexedDB | ADR 0004 §2 leaves the move to IndexedDB to 7.6. Today everything is in `localStorage`, under the 450 KB budget (§8) |
| No tamper-proofing, no public verification | The same rule (§9): the UI never claims records are tamper-proof |
| Export and reset | The dashboard already exports and resets progress and the bounty ledger (§9, §11). 7.6's archive export extends this one, rather than adding a second |

## P6-01-01, P6-01-03 Evidence capability matrix (live)

Generated from the registry, `labsByLesson`, `concept-map.ts`, the expedition catalog and the 7.5 destinations, on the 7.5 stack. The early audit listed five labs; 7.4 shipped eleven. Counts in brackets are the concept-mapped items recorded per attempt.

| # | Lesson | Territory | Completion | Simulation | Quiz | Challenge (runner-graded) | Lab | Phase 6 expedition | Lesson concepts |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `circuit-breaker-recovery` | breaker-ridge | ✓ | ✓ | ✓ (3 items) | ✓ (4 tests) | – | – | 2 |
| 2 | `graceful-degradation` | breaker-ridge | ✓ | ✓ | ✓ (6 items) | – | – | – | 1 |
| 3 | `duplicate-writes` | phantom-flats | ✓ | ✓ | ✓ (5 items) | warm-up (optional) (5 tests) | `phantom-post` (2 goals) | land-office | 2 |
| 4 | `taskgroup` | the-forge | ✓ | ✓ | ✓ (4 items) | – | `posse-stays-together` (2 goals) | – | 2 |
| 5 | `to-thread` | the-forge | ✓ | ✓ | ✓ (5 items) | ✓ (5 tests) | – | – | 2 |
| 6 | `context-vars` | the-forge | ✓ | ✓ | ✓ (5 items) | ✓ (6 tests) | – | – | 2 |
| 7 | `distributed-systems-failure-recovery-01` | breaker-ridge | ✓ | ✓ | ✓ (6 items) | warm-up (optional) (6 tests) | – | – | 3 |
| 8 | `deadlines-and-concurrency` | deadlock-canyon | ✓ | ✓ | ✓ (7 items) | warm-up (optional) (5 tests) | – | – | 2 |
| 9 | `backpressure-and-failures` | breaker-ridge | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 10 | `service-boundaries` | phantom-flats | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 11 | `outbox-and-replay-safety` | phantom-flats | ✓ | ✓ | ✓ (7 items) | – | – | land-office | 2 |
| 12 | `sagas-and-clock-skew` | phantom-flats | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 13 | `replication-and-quorums` | phantom-flats | ✓ | ✓ | ✓ (7 items) | – | – | – | 1 |
| 14 | `data-distribution-and-repair` | phantom-flats | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 15 | `testing-assumptions` | the-last-outpost | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 16 | `poison-messages-and-shedding` | signal-basin | ✓ | ✓ | ✓ (7 items) | – | `poisoned-dispatch` (2 goals) | – | 2 |
| 17 | `retries-and-shutdown` | breaker-ridge | ✓ | ✓ | ✓ (7 items) | – | `retry-stampede` (2 goals) | – | 2 |
| 18 | `tail-latency-and-isolation` | breaker-ridge | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 19 | `controlling-downstream-work` | breaker-ridge | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 20 | `recovery-stampede` | breaker-ridge | ✓ | ✓ | ✓ (7 items) | ✓ (7 tests) | `half-open-stampede` (2 goals) | – | 2 |
| 21 | `last-item` | phantom-flats | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | `last-item-lab` (4 goals) | land-office | 2 |
| 22 | `expiring-claim` | deadlock-canyon | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | `lease-expiration-lab` (2 goals) | – | 2 |
| 23 | `what-happened-vs-known` | signal-basin | ✓ | ✓ | ✓ (6 items) | – | – | – | 2 |
| 24 | `vanishing-checkpoint` | signal-basin | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | `checkpoint-paradox-lab` (3 goals) | – | 2 |
| 25 | `cache-creek` | breaker-ridge | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | `cache-creek-lab` (2 goals) | – | 2 |
| 26 | `overloaded-outpost` | signal-basin | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | `overloaded-outpost-lab` (2 goals) | – | 2 |
| 27 | `noisy-neighbor` | breaker-ridge | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 1 |
| 28 | `adaptive-limits` | breaker-ridge | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 29 | `phantom-commit` | phantom-flats | ✓ | ✓ | ✓ (5 items) | ✓ (6 tests) | – | land-office | 2 |
| 30 | `out-of-order` | signal-basin | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 31 | `snapshot-smuggler` | phantom-flats | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 32 | `green-dashboard` | the-last-outpost | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | `silent-outpost` (2 goals) | – | 2 |
| 33 | `two-version-frontier` | phantom-flats | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 34 | `stale-marshal` | deadlock-canyon | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | land-office | 2 |

**What it shows:**
- **Every lesson** has completion evidence and a concept-mapped quiz.
- **Runner-graded challenges** exist for 20 lessons (three of them optional warm-ups), recorded per test. The kit's caveat that challenges are self-reported doesn't apply here.
- **Eleven lessons** have lab runs with per-goal outcomes (practical, replayable), one lab per lesson.
- **One Phase 6 expedition** (*The Land Office Rush*) has graded stage runs.

**Decided in #246 (owner, 2026-12-08): the table is approved.**

| Source | Evidence kind |
|---|---|
| Lesson and simulation completion | completion: participation, not competence |
| Quiz attempts (per-question answers) | assessment: item-level, concept-mapped |
| Challenge attempts (runner-graded, per-test outcomes) | automated-assessment: executed and graded by the runner, not self-reported |
| Optional warm-up challenges | automated-assessment, never *required* for an award (#158) |
| Lab runs (per-goal outcomes, replayable) | practical (lab replay) |
| Phase 6 expedition stage runs | practical (capstone), eligible for expedition seals |

Every award records the provenance caveat: evidence is stored in the browser and is not tamper-proof, and 7.6 makes no verification claim. The kit's note that "coding challenge completion is not execution verification" does not apply here, because challenges are executed by the runner.

**Missing data is unknown, never failed or passed.** That covers a lesson with no lab, a challenge never attempted, and records from before attempt detail existed (#165).

## P6-01-02 Baseline tests

On the top of the 7.5 stack (`phase_7/7.5-qa`):
- vitest: 106 files and 2107 tests passed;
- Playwright (desktop, mobile and both Midnight projects): 1546 passed and 314 skipped by design;
- lint and `tsc -b`: clean.

The visual job waits for #359. 7.6 must leave all of these passing. `registry-baseline.test.ts` pins the content 7.6 reads.

## P6-01-04 Adapter ownership

The passport **derives** its evidence. It never copies it, so the progress store stays the only source of truth, and it's already synced (ADR 0004). Approved in #365 (2).

| Source | Owner (writes) | Passport reads through | Evidence kind (#246) |
|---|---|---|---|
| Lesson and simulation completion | `src/progress` | the 7.5 evidence adapter (`src/atlas/evidence.ts`, #362) | completion |
| Quiz attempts and per-question answers | `src/progress` (attempt detail, #165) | `progress/evidence.ts` plus `concept-map.ts` | assessment |
| Challenge attempts and per-test outcomes | `src/progress`, graded by `services/runner` | the same | automated-assessment |
| Lab runs and per-goal outcomes | `src/progress` (7.4 records) | `progress/evidence.ts` (`labRunMeetsAllGoals`) | practical (replayable) |
| Phase 6 expedition stage runs | `src/progress/expedition-progress.ts` | that module | practical (capstone) |
| Territories | `src/content/atlas` (7.5) | `destinations.ts` | not evidence, only grouping |
| Atlas Routes | `src/content/atlas/routes.ts` (7.5) | `routeProgress` | not evidence, only seal requirements |
| Competencies | `src/content/concepts.ts` (draft, #164) | directly | not evidence |
| Award records (new) | `src/passport` | `src/passport` | not evidence: an award points to evidence ids |

Modules follow the kit's layout, adapted to the repo: `src/passport/{definitions,evidence,evaluation,awards,persistence,recommendations,exports}`. The capstone work (#120) goes in `src/passport/capstones` only if #120 proceeds. Pages go in `src/components/passport/`.

## P6-01-05 Routes

`/passport` and its children collide with no existing route. #244 settled the naming, so the kit's `/passport/expeditions` becomes `/passport/seals` (seals for Atlas Routes). Approved in #365 (1, 4). "Passport" goes in the header after Atlas (#72).

## P6-01-06 Version digest

SHA-256 over canonical JSON: sorted keys, no whitespace, UTF-8. It excludes the lifecycle fields (`status`, `reviewedAt`, `reviewedBy`, `publishedAt`) and needs **no dependency**, since `crypto.subtle.digest` is already used in `src/sync/recovery-code.ts`. A published definition never changes: a change is a new version. An award keeps the digest it was earned under. Approved in #365 (6).

## P6-01-07 Registry references

Checked against the live registries:

| Reference | Result |
|---|---|
| The inventory's 24 competency ids are in `concepts.ts` | all 24 |
| Every competency id in the seven qualification drafts (`Q-*.md`) | all resolve |
| Every candidate practical lab named in the inventory and qualifications | all 11 ship; Q-XT-001 names three of them |
| Kit lesson ids (`lesson-circuit-breaker`, …) | kit-only names; map them to repo slugs through the concept map, not by string |

**A gap for #116:** for eight competencies, the candidate lab's goals don't exercise the competency, according to `concept-map.ts`:
- C-BR-02 (`half-open-stampede`);
- C-PF-02 and C-PF-03 (`phantom-post`);
- C-SB-02 (`retry-stampede`);
- C-LO-02 (`silent-outpost`);
- C-FG-01, C-FG-02 and C-FG-03 (`poisoned-dispatch`).

The kit forbids substituting weaker evidence to force publication. So these competencies' endorsements, and any qualification that needs them, stay **insufficient evidence** until #116 assigns real practical evidence. Q-FG-001 already asks for "genuinely verified Python … results", and the runner-graded challenges for C-FG-* are a likely fit.

## P6-01-08 Competency dependency DAG

The inventory and the qualification drafts declare **no** competency-to-competency dependencies, so the DAG is empty and trivially acyclic. The 7.5 graph's `recommended-prerequisite` edges connect missions, not competencies, and #88's validator already rejects cycles in them. The 7.6 evaluator will still validate the DAG (and depth, node count, duplicates and impossible thresholds) before evaluation. Approved in #365 (5).

## P6-01-09 Budgets

The kit's budgets: 10,000 evidence records, a 10 MiB import, depth 12, 500 rule nodes, 20,000 reflection characters, and 500 KB compressed initial assets.

- **Initial assets:** the app's shared initial JS and CSS are already about **508 KB gzipped** (`index` 193 KB, a shared chunk 293 KB, CSS 9 KB, others 13 KB), before any passport code. The whole-page budget can't hold. #365 (7) set at most 60 KB gzipped for the passport's own chunks and art, with the whole page under 750 KB as 7.5 measured. Shrinking the shared chunk would be separate work.
- **Evidence size:** with derived evidence (#365, 2), the passport stores only award records: tens, not 10,000. They fit a `localStorage` key with its own budget, so the IndexedDB move ADR 0004 left to 7.6 isn't needed yet (#365, 3, approved).
- **Route size:** the passport routes are lazy, like the Marshal's Log and the atlas.

## Gate C vertical slice: Breaker Ridge

Everything the kit's slice names has now shipped:
- `circuit-breaker-recovery` and `recovery-stampede` (quiz and runner-graded challenge);
- the `half-open-stampede` lab;
- the Surviving the Cascade route (draft until #350).

The slice is the Breaker Ridge stamp, the C-BR-01 and C-BR-03 endorsements, Q-BR-001 and one print card. Q-BR-001 also needs C-BR-02, which has no practical evidence (see P6-01-07). #365 (8) decided: it shows as insufficient evidence until #116 settles it.

## Dependencies

| Dependency | State |
|---|---|
| #65 challenge results in progress | **Done** |
| 7.4 signed off (#107) | **Done** (closed) |
| 7.5 signed off (#113) | **Done:** #113 closed 2026-12-15. #350 approved; the screen reader pass moved to #254 (#363) |
| One territory per lesson (#241) | **Decided:** the merged art families |
| Expedition naming (#244) | **Decided:** Atlas Routes; "expedition" stays Phase 6 |

## Open decisions

| Ticket | Decision |
|---|---|
| #246 | Which records count as evidence, and as what kind: **decided 2026-12-08, table approved** |
| #244 | Expedition naming: **decided 2026-12-08, Atlas Routes** |
| #241 | One territory per lesson: **decided 2026-12-08** |
| #365 | The 7.6 contracts: **decided 2026-12-15, all recommendations accepted** |
