# 7.6 architecture gate: Field Passport (#114). Early audit

An **early** Gate A audit for sub-phase 7.6, the Field Passport. Recorded 2026-12-08 against `phase_7/7.0` at `bf67a72`. 7.6 formally starts after 7.4 (#107) and 7.5 (#113) are signed off. This pass reconciles what the app records **today**, so the evidence questions are settled before anything is built. **Re-run P6-01-01, -02 and -07 after 7.5 merges.** It changes no product code.

Sources: the [7.6 kit](phase6/README.md), [DESIGN-FREEZE](phase6/docs/DESIGN-FREEZE.md), [ARCHITECTURE](phase6/docs/ARCHITECTURE.md), [evidence-source-audit.csv](phase6/docs/evidence-source-audit.csv), [ADR 0004](../adr/0004-marshals-log.md) (the Marshal's Log, roadmap Phase 5), and the early 7.5 audit ([phase5-gate.md](phase5-gate.md)).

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

## P6-01-03 Evidence capability matrix (live)

The kit's `evidence-source-audit.csv` marks every lesson "inspect; runtime not audited". This is the audit, from the registry, `concept-map.ts` and the expedition catalog. Counts in brackets are the concept-mapped items recorded per attempt.

| # | Lesson | Completion | Simulation | Quiz | Challenge (runner-graded) | Lab | Phase 6 expedition | Lesson concepts |
|---|---|---|---|---|---|---|---|---|
| 1 | `circuit-breaker-recovery` | ✓ | ✓ | ✓ (3 items) | ✓ (4 tests) | – | – | 2 |
| 2 | `graceful-degradation` | ✓ | ✓ | ✓ (4 items) | – | – | – | 1 |
| 3 | `duplicate-writes` | ✓ | ✓ | ✓ (4 items) | warm-up (optional) (5 tests) | – | land-office | 2 |
| 4 | `taskgroup` | ✓ | ✓ | ✓ (4 items) | – | – | – | 2 |
| 5 | `to-thread` | ✓ | ✓ | ✓ (4 items) | ✓ (5 tests) | – | – | 2 |
| 6 | `context-vars` | ✓ | ✓ | ✓ (4 items) | ✓ (6 tests) | – | – | 2 |
| 7 | `distributed-systems-failure-recovery-01` | ✓ | ✓ | ✓ (6 items) | warm-up (optional) (6 tests) | – | – | 3 |
| 8 | `deadlines-and-concurrency` | ✓ | ✓ | ✓ (7 items) | warm-up (optional) (5 tests) | – | – | 2 |
| 9 | `backpressure-and-failures` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 10 | `service-boundaries` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 11 | `outbox-and-replay-safety` | ✓ | ✓ | ✓ (7 items) | – | – | land-office | 2 |
| 12 | `sagas-and-clock-skew` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 13 | `replication-and-quorums` | ✓ | ✓ | ✓ (7 items) | – | – | – | 1 |
| 14 | `data-distribution-and-repair` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 15 | `testing-assumptions` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 16 | `poison-messages-and-shedding` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 17 | `retries-and-shutdown` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 18 | `tail-latency-and-isolation` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 19 | `controlling-downstream-work` | ✓ | ✓ | ✓ (7 items) | – | – | – | 2 |
| 20 | `recovery-stampede` | ✓ | ✓ | ✓ (7 items) | ✓ (7 tests) | – | – | 2 |
| 21 | `last-item` | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | ✓ (4 goals) | land-office | 2 |
| 22 | `expiring-claim` | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | ✓ (2 goals) | – | 2 |
| 23 | `what-happened-vs-known` | ✓ | ✓ | ✓ (6 items) | – | – | – | 2 |
| 24 | `vanishing-checkpoint` | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | ✓ (3 goals) | – | 2 |
| 25 | `cache-creek` | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | ✓ (2 goals) | – | 2 |
| 26 | `overloaded-outpost` | ✓ | ✓ | ✓ (7 items) | ✓ (6 tests) | ✓ (2 goals) | – | 2 |
| 27 | `noisy-neighbor` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 1 |
| 28 | `adaptive-limits` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 29 | `phantom-commit` | ✓ | ✓ | ✓ (5 items) | ✓ (6 tests) | – | land-office | 2 |
| 30 | `out-of-order` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 31 | `snapshot-smuggler` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 32 | `green-dashboard` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 33 | `two-version-frontier` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | – | 2 |
| 34 | `stale-marshal` | ✓ | ✓ | ✓ (6 items) | ✓ (6 tests) | – | land-office | 2 |

**What it shows:**
- **Every lesson** has completion evidence and a concept-mapped quiz.
- **Runner-graded challenges** exist for most lessons, recorded per test. The kit's caveat that challenges are self-reported doesn't apply here.
- **Five lessons** have lab runs with per-goal outcomes (practical, replayable).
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

## P6-01-05 Routes (provisional)

`/passport` and its children (`/passport/territories`, `/passport/competencies/:id`, `/passport/qualifications/:id`, `/passport/expeditions`, `/passport/evidence/:id`, `/passport/exports`) collide with no existing route. The kit's `/passport/expeditions` (seals) depends on the naming in **#244**: seals for Phase 6 *Expeditions*, for 7.5 *Routes*, or both. The header nav gains "Passport" in 7.6 (planned in #72).

## P6-01-06 Version digest

SHA-256 over sorted-key JSON, excluding lifecycle metadata. It needs **no dependency**: `crypto.subtle.digest` is already used in `src/sync/recovery-code.ts`. Definitions are immutable once published, and a changed definition gets a new version.

## P6-01-09 Budgets

The kit's budgets: 10,000 evidence records, 10 MiB import, depth 12, 500 rule nodes, 20,000 reflection characters, 500 KB compressed initial assets.

**Two notes:**
- **Evidence size:** 10,000 evidence records won't fit ADR 0004's 450 KB `localStorage` budget, so the ledger needs the IndexedDB move ADR 0004 left to 7.6. Evidence should be **derived** from progress through read-only adapters where possible, rather than copied, so there's one source of truth.
- **Route size:** the passport route is lazy-loaded, like the Marshal's Log (ADR 0004 §8, under +25 KB gzipped to the main bundle).

## Gate C vertical slice: needs revising at the real gate

The kit's Breaker Ridge slice names `half-open-stampede` (a 7.4 pilot, not built) and *Surviving the Cascade* (a 7.5 path, not built, and possibly renamed by #244). At the real gate, choose a slice from what has shipped by then. A possible fallback is `circuit-breaker-recovery` (quiz and runner-graded challenge), the Breaker Ridge stamp, and the related concepts' endorsements.

## Dependencies

| Dependency | State |
|---|---|
| #65 challenge results in progress | **Done** (closed as completed; challenges count in `getLessonCompletion`) |
| 7.4 signed off (#107) | Not started (gate #243) |
| 7.5 signed off (#113) | Not started (early audit #245) |
| One territory per lesson, for stamps | **#241** |

## Open decisions

| Ticket | Decision |
|---|---|
| #246 | Which records count as evidence, and as what kind: **decided 2026-12-08, table approved** |
| #244 | Expedition naming, which also decides what "expedition seals" are for |
| #241 | One territory per lesson, which decides the stamps |
