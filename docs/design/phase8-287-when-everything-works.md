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
| `src/content/registry-baseline.json` | The capstone's quiz, simulation and challenge change, and six modules are added. **Needs the owner's approval** (the file says to regenerate only for an approved change) |
| `docs/design/phase2/assets/asset-manifest.json` | Six `pending-original-art` entries; the family sets each lesson's territory |
| `src/content/atlas/placements.json` | Six markers, inside their territories and clear of landmarks and other markers |
| `src/content/atlas/atlas.test.ts` | Territory counts |
| `src/content/concept-map.ts` | Six entries; the capstone's entry is rewritten |
| `src/content/bounties.ts` | Quiz and challenge bounties for the six; the capstone's challenge bounty changes rank; catalog version 5 → 6 |
| `src/bounties/scheduler.test.ts` | The golden schedule changes with the catalog |
| `src/passport/definitions/competencies.ts` | Draft rules naming the capstone's `idempotency` and `taskgroup` questions are pointed at lessons 9 and 10. Every passport definition is still a draft (decision 372, item 7), so nobody's credentials change |
| `src/content/optional-warmups.test.ts` | The backoff warm-up leaves the trail (below) |
| `src/content/failure-recovery.test.ts` | New step and question counts |
| `services/runner` challenges, reference solutions and `contract/challenges.json` | Seven new challenges; the backoff warm-up retired |
| Screenshot baselines | Trail numbers after lesson 6 shift by six, and the Atlas gains markers. **Needs the owner's approval** |

## Compatibility

- **Saved progress** is keyed by lesson slug. The capstone keeps its slug and id, so earlier completions stay. Its lab stays optional, so completion doesn't change. Earlier quiz passes stay passed; the new question ids only affect future attempts.
- **The backoff warm-up** (`challenge-warmup-backoff`) can't stay on the capstone, because a lesson has one Proving Grounds and the capstone's must be the recovery coordinator. Lesson 8 needs a lab with the contract the brief specifies (a `False` result, invalid arguments, exhaustion returning `False`), which the warm-up doesn't have. The warm-up is therefore retired from the trail and the runner. It was optional, so no completion changes; earlier attempts stay in saved progress under the capstone. **Needs the owner's approval.**
- **No new content types, schemas, activity types or UI.** Everything uses the existing text, code and callout blocks, simulation steps, quiz question types and challenge format.

## Overlap with existing lessons

| New lesson | Builds on |
|---|---|
| The Missing Supply Crate | Lesson 3 (Duplicate Writes) for retried writes; points ahead to Correct at the Boundary and The Last Item Problem |
| The Silent Relay | Points ahead to The Success Nobody Heard About (retry storms) and Don't Multiply the Damage (retry budgets) |
| The Shipment That Arrived Twice | Lesson 3 (Duplicate Writes) for idempotency keys on HTTP requests; this lesson covers message redelivery |
| The Fractured Watch | Lesson 4 (TaskGroup: The Posse Stays Together); this lesson focuses on health checks, expected versus unexpected failures and `ExceptionGroup` handling |

(The delivery report is added below when the work is complete.)
