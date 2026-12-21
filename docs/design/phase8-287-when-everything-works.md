# Issue 287: decomposing "When Everything Works Until It Doesn't"

Brief: `refactors/refactor-when-everything-works.md` (owner's working folder, not in the repository). This file is the content migration plan its Stage 1 asks for, the owner's decisions, and, once the work is done, the delivery report.

## Owner decisions (2026-12-20)

1. **Full split as written**: six focused lessons and a cumulative capstone. Four of the six overlap lessons already on the trail (see "Overlap" below); each new lesson builds on and links to the lesson it overlaps instead of repeating it.
2. **Trail position**: the six new lessons take trail positions 7–12 and the capstone follows at 13. `READY_LESSON_COUNT` rises from 6 to 13.
3. **The capstone's lab stays optional**, as its only coding exercise is today, so no learner's completion changes.

The older note `refactors/distributed-systems-failure-recovery-01.md` recommends not splitting; decision 1 supersedes it.

## The original lesson

| Part | Today |
|---|---|
| Lesson | `distributed-systems-failure-recovery-01`, id `lesson-failure-recovery-01`, 55 minutes, eight short blocks |
| Failure Range | `sim-failure-recovery-01`, 4 steps |
| Knowledge Check | `quiz-failure-recovery-01`, 6 questions: `race`, `jitter`, `idempotency`, `taskgroup`, `cache`, `protocol` |
| Proving Grounds | `challenge-warmup-backoff`, an optional Greenhorn warm-up |

## New lesson inventory

| # | Slug | Title | Minutes | Territory (art family) | Proving Grounds |
|---|---|---|---|---|---|
| 7 | `missing-supply-crate` | The Missing Supply Crate | 30 | deadlock-canyon | `challenge-missing-supply-crate` |
| 8 | `silent-relay` | The Silent Relay | 30 | signal-basin | `challenge-silent-relay` |
| 9 | `shipment-arrived-twice` | The Shipment That Arrived Twice | 30 | phantom-flats | `challenge-shipment-arrived-twice` |
| 10 | `fractured-watch` | The Fractured Watch | 30 | the-forge | `challenge-fractured-watch` |
| 11 | `badge-without-bloodline` | A Badge Without a Bloodline | 25 | the-forge | `challenge-badge-without-bloodline` |
| 12 | `yesterdays-weather` | Yesterday's Weather Report | 25 | the-forge | `challenge-yesterdays-weather` |
| 13 | `distributed-systems-failure-recovery-01` (kept) | When Everything Works Until It Doesn't | 40 | breaker-ridge (kept) | `challenge-recovery-coordinator` (optional) |

Each new lesson gets ids `lesson-<slug>`, `sim-<slug>` and `quiz-<slug>`. Their labs are required, like the other refactored lessons' labs (circuit breaker, to_thread, ContextVars). Every lab runs in the existing grader: Python 3.12 with pytest and the standard library, so the async labs use `asyncio.run` and the database labs use `sqlite3`.

## Migration map: where the original content goes

| Original content | New home |
|---|---|
| Race condition callout (inventory 10, two purchases, final 8) | Lesson 7's worked example and simulation |
| Retry text (503, 503, 200; bounded delays; jitter; mock sleep) | Lesson 8's worked example and simulation |
| Message redelivery callout (commit, crash before ack) | Lesson 9's simulation and worked example |
| TaskGroup sentence | Lesson 10 |
| Protocol sentence and `HealthChecker` | Lesson 11 |
| `lru_cache` sentence | Lesson 12 |
| `check_with_retry` and `check_all` starter, test prompt, debrief | Lesson 13 (capstone) and its lab |
| Quiz questions `race`, `jitter`, `idempotency`, `taskgroup`, `cache`, `protocol` | Rewritten for lessons 7–12. The capstone's quiz becomes cumulative questions with new ids |

## References to update

| File | Change |
|---|---|
| `src/content/registry.ts` | Add six modules before the capstone; the capstone's challenge changes |
| `src/content/release.ts` and its test | `READY_LESSON_COUNT` 6 → 13 |
| `src/content/registry-baseline.json` | The capstone's quiz, simulation and challenge change, and six modules are added. Regenerated with the owner's approval (2026-12-20) |
| `docs/design/phase2/assets/asset-manifest.json` | Six `pending-original-art` entries; the family sets each lesson's territory |
| `src/content/atlas/placements.json` | Six markers, inside their territories and clear of landmarks and other markers |
| `src/content/atlas/atlas.test.ts` | Territory counts |
| `src/content/concept-map.ts` | Six entries; the capstone's entry is rewritten |
| `src/content/bounties.ts` | Quiz and challenge bounties for the six; the capstone's challenge bounty moves from a Greenhorn warm-up to Deputy; catalog version 5 → 6 |
| `src/bounties/scheduler.test.ts` | The golden schedule changes with the catalog |
| `src/passport/definitions/competencies.ts` | Draft rules that named the capstone's old questions (`idempotency`, `taskgroup`, `race`, `jitter`, `cache`, `protocol`) now point at the matching questions in lessons 7–12. Each rule's Introduced and Applied lists are recomputed from the concept map, as `definitions.test.ts` requires. C-BR-02, C-SB-01, C-FG-02 and C-XT-01 gain a second practical activity, so their Demonstrated level becomes available. Every passport definition is still a draft (decision 372, item 7), so nobody's credentials change |
| `src/content/optional-warmups.test.ts` | The backoff warm-up leaves the trail (below) |
| `src/content/failure-recovery.test.ts` | New step and question counts |
| `services/runner` challenges, reference solutions and `contract/challenges.json` | Seven new challenges; the backoff warm-up retired |
| Screenshot baselines | Trail numbers after lesson 6 shift by six, and the Atlas gains markers. Regenerated with the owner's approval (2026-12-20) |

## Compatibility

- **Saved progress** is keyed by lesson slug. The capstone keeps its slug and id, so earlier completions stay. Its lab stays optional, so completion doesn't change. Earlier quiz passes stay passed; the new question ids only affect future attempts.
- **The backoff warm-up** (`challenge-warmup-backoff`) can't stay on the capstone, because a lesson has one Proving Grounds and the capstone's must be the recovery coordinator. Lesson 8 needs a lab with the contract the brief specifies (a `False` result, invalid arguments, exhaustion returning `False`), which the warm-up doesn't have. The warm-up is therefore retired from the trail and the runner. It was optional, so no completion changes; earlier attempts stay in saved progress under the capstone. Approved by the owner (2026-12-20).
- **No new content types, schemas, activity types or UI.** Everything uses the existing text, code and callout blocks, simulation steps, quiz question types and challenge format.

## Overlap with existing lessons

| New lesson | Builds on |
|---|---|
| The Missing Supply Crate | Lesson 3 (Duplicate Writes) for retried writes; points ahead to Correct at the Boundary and The Last Item Problem |
| The Silent Relay | Points ahead to The Success Nobody Heard About (retry storms) and Don't Multiply the Damage (retry budgets) |
| The Shipment That Arrived Twice | Lesson 3 (Duplicate Writes) for idempotency keys on HTTP requests; this lesson covers message redelivery |
| The Fractured Watch | Lesson 4 (TaskGroup: The Posse Stays Together); this lesson focuses on health checks, expected versus unexpected failures and `ExceptionGroup` handling |


## Delivery report

### Files

- **New lessons (positions 7–12):** for each slug, a lesson, simulation, quiz and challenge under `src/content/{lessons,simulations,quizzes,challenges}/`. For each lab, a starter, tests and a reference solution under `services/runner`, registered in `challenges/__init__.py`.
- **Capstone (position 13, slug and id unchanged):** rewrites `src/content/lessons/failure-recovery.ts`, `simulations/failure-recovery.ts` and `quizzes/failure-recovery.ts`. Adds `challenges/recovery-coordinator.ts` and its runner files.
- **Retired:** the backoff warm-up (`challenge-warmup-backoff`), meaning its content file, runner starter and tests, and reference solution.
- **Wiring:** see the "References to update" table above. Also changed: `src/components/workspace/workspace.test.tsx`, because no lesson on the trail lacks numbered sections any more, so its no-index case now uses its own input.

### Lesson, simulation, quiz and lab inventory

| # | Lesson | Minutes | Simulation (steps) | Quiz (questions, pass mark) | Lab (tests) | Lab counts toward completion |
|---|---|---|---|---|---|---|
| 7 | The Missing Supply Crate | 30 | Two Orders, One Count (5) | 6, 75% | `challenge-missing-supply-crate` (6) | yes |
| 8 | The Silent Relay | 30 | Three Calls to Dry Gulch (5) | 6, 75% | `challenge-silent-relay` (6) | yes |
| 9 | The Shipment That Arrived Twice | 30 | The Crash Before the Ack (5) | 6, 75% | `challenge-shipment-arrived-twice` (5) | yes |
| 10 | The Fractured Watch | 30 | One Round, Three Lookouts (5) | 6, 75% | `challenge-fractured-watch` (5) | yes |
| 11 | A Badge Without a Bloodline | 25 | Who Gets a Badge? (4) | 5, 75% | `challenge-badge-without-bloodline` (6) | yes |
| 12 | Yesterday's Weather Report | 25 | The Forecast That Never Changed (5) | 6, 75% | `challenge-yesterdays-weather` (5) | yes |
| 13 | When Everything Works Until It Doesn't (capstone) | 40 | One Bad Night at Fort Ledger (5) | 7, 80% | `challenge-recovery-coordinator` (5) | no (optional, as before) |

The original lesson was a single 55-minute module. The trail now covers the same material in 210 minutes.

### Objectives and assessment coverage

Every quiz question and lab test is mapped to its concepts in `src/content/concept-map.ts`. `concept-map.test.ts` checks that every module is covered, every item is mapped, every concept is assessed by at least two items, and every concept has practical work.

Each lesson's Field Manual follows the brief's 8-step progression and teaches what its quiz and lab ask for. Every executable code block was run, and it matches its reference solution.

### Validation

- **Labs:** each reference solution passes through the real harness (`tests/test_harness.py`). Flawed variants fail their lab's tests: racy, check-then-insert, two transactions, sequential, swallowed cancellation, uncapped backoff, and unhashable cache keys.
- **Runner:** 397 pytest tests pass. Ruff lint and format checks are clean. `contract/challenges.json` was regenerated.
- **Frontend:** `tsc -b` and ESLint are clean on tracked files. The full vitest suite passes after the approved baseline and budget changes.
- **Playwright:** 1,809 passed and 337 skipped. The 8 failures were one test on desktop and mobile that expected 45 Atlas directory destinations; it now expects 51 and passes.
- **Visual (Docker, pinned image):** 256 passed. Only the two Atlas directory baselines changed (51 destinations).

### Compatibility

See "Compatibility" above. Saved progress, completions and credentials are unaffected: the capstone keeps its slug, id and optional lab, and every passport rule is still a draft. Attempts at the retired warm-up stay in saved progress.

### Remaining limitations

- **Art:** the six new lessons use `pending-original-art` placeholders until original art exists.
- **Bounty prerequisites:** the capstone's bounties require four of its six prerequisite lessons, because the catalog allows at most four.

### Decisions requiring approval

All four were approved by the owner on 2026-12-20.


1. **Retire the backoff warm-up** (see Compatibility).
2. **Regenerate `src/content/registry-baseline.json`** for the capstone's changed quiz, simulation and challenge, plus the six added modules.
3. **Raise the progress and sync budgets (ADR 0004 §8).** A worst-case year, with 40 attempts at every quiz and challenge, now measures 586.6 KB against the 500 KB budget. Its first sync is 3,121 rows against the test's 3,000 limit. Both scale with the number of activities, and this change adds 12 graded activities. Raised to 650 KB and 3,500 rows.
4. **Regenerate the screenshot baselines.** Trail numbers after lesson 6 shift, and the Atlas gains markers.
