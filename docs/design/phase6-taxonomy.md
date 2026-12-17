# 7.6 competency taxonomy and curriculum audit (#116)

This document records the P6-03 audit, the draft definitions it produced, and what is still missing. The definitions are data in `src/passport/definitions/`, and `definitions.test.ts` checks them against the live content. **Everything is a draft.** The owner accepted every decision in **#372** on 2026-12-15. Nothing can be awarded until the owner signs off on publication; the evaluator (#118) is described in [phase6-evaluator.md](phase6-evaluator.md). The lessons will be revised again after Phase 7, and each revision is a new definition version.

Sources:

- the 7.6 gate ([phase6-gate.md](phase6-gate.md), #114);
- the kit's [competency inventory](phase6/docs/competency-inventory.csv), [evidence-source audit](phase6/docs/evidence-source-audit.csv) and [qualification drafts](phase6/qualifications/);
- [DESIGN-FREEZE](phase6/docs/DESIGN-FREEZE.md) decisions 4, 5, 7, 17 and 18;
- `src/content/concept-map.ts` (reviewed in #166).

Every number below comes from the registries on `phase_7a/7a.0` as of 2026-12-15.

## P6-03-01 Lesson IDs

The kit lists 34 lessons by kit-only ids. All 34 map to the 34 modules in the registry, and no module is left over. Two names differ beyond the `lesson-` prefix and `-01` suffix: `lesson-circuit-breaker` and `lesson-failure-recovery-01`.

Nine lessons sit in a different territory on the 7.5 atlas (#88, #241) from the kit's guess, marked **(moved)**. The atlas wins for where a lesson is. A competency's **domain** is a separate grouping, and stays as drafted.

| Kit id                                   | Registry slug                             | Kit territory    | Atlas territory              |
| ---------------------------------------- | ----------------------------------------- | ---------------- | ---------------------------- |
| `lesson-circuit-breaker`                 | `circuit-breaker-recovery`                | breaker-ridge    | breaker-ridge                |
| `lesson-graceful-degradation`            | `graceful-degradation`                    | breaker-ridge    | breaker-ridge                |
| `lesson-duplicate-writes`                | `duplicate-writes`                        | phantom-flats    | phantom-flats                |
| `lesson-taskgroup`                       | `taskgroup`                               | deadlock-canyon  | the-forge **(moved)**        |
| `lesson-to-thread`                       | `to-thread`                               | the-forge        | the-forge                    |
| `lesson-context-vars`                    | `context-vars`                            | the-forge        | the-forge                    |
| `lesson-failure-recovery-01`             | `distributed-systems-failure-recovery-01` | breaker-ridge    | breaker-ridge                |
| `lesson-deadlines-and-concurrency-01`    | `deadlines-and-concurrency`               | deadlock-canyon  | deadlock-canyon              |
| `lesson-backpressure-and-failures-01`    | `backpressure-and-failures`               | signal-basin     | breaker-ridge **(moved)**    |
| `lesson-service-boundaries-01`           | `service-boundaries`                      | phantom-flats    | phantom-flats                |
| `lesson-outbox-and-replay-safety-01`     | `outbox-and-replay-safety`                | phantom-flats    | phantom-flats                |
| `lesson-sagas-and-clock-skew-01`         | `sagas-and-clock-skew`                    | phantom-flats    | phantom-flats                |
| `lesson-replication-and-quorums-01`      | `replication-and-quorums`                 | phantom-flats    | phantom-flats                |
| `lesson-data-distribution-and-repair-01` | `data-distribution-and-repair`            | phantom-flats    | phantom-flats                |
| `lesson-testing-assumptions-01`          | `testing-assumptions`                     | the-forge        | the-last-outpost **(moved)** |
| `lesson-poison-messages-and-shedding-01` | `poison-messages-and-shedding`            | the-forge        | signal-basin **(moved)**     |
| `lesson-retries-and-shutdown-01`         | `retries-and-shutdown`                    | signal-basin     | breaker-ridge **(moved)**    |
| `lesson-tail-latency-and-isolation-01`   | `tail-latency-and-isolation`              | breaker-ridge    | breaker-ridge                |
| `lesson-controlling-downstream-work-01`  | `controlling-downstream-work`             | signal-basin     | breaker-ridge **(moved)**    |
| `lesson-recovery-stampede-01`            | `recovery-stampede`                       | breaker-ridge    | breaker-ridge                |
| `lesson-last-item-01`                    | `last-item`                               | phantom-flats    | phantom-flats                |
| `lesson-expiring-claim-01`               | `expiring-claim`                          | deadlock-canyon  | deadlock-canyon              |
| `lesson-what-happened-vs-known-01`       | `what-happened-vs-known`                  | the-last-outpost | signal-basin **(moved)**     |
| `lesson-vanishing-checkpoint-01`         | `vanishing-checkpoint`                    | signal-basin     | signal-basin                 |
| `lesson-cache-creek-01`                  | `cache-creek`                             | breaker-ridge    | breaker-ridge                |
| `lesson-overloaded-outpost-01`           | `overloaded-outpost`                      | signal-basin     | signal-basin                 |
| `lesson-noisy-neighbor-01`               | `noisy-neighbor`                          | deadlock-canyon  | breaker-ridge **(moved)**    |
| `lesson-adaptive-limits-01`              | `adaptive-limits`                         | breaker-ridge    | breaker-ridge                |
| `lesson-phantom-commit-01`               | `phantom-commit`                          | phantom-flats    | phantom-flats                |
| `lesson-out-of-order-01`                 | `out-of-order`                            | signal-basin     | signal-basin                 |
| `lesson-snapshot-smuggler-01`            | `snapshot-smuggler`                       | phantom-flats    | phantom-flats                |
| `lesson-green-dashboard-01`              | `green-dashboard`                         | the-last-outpost | the-last-outpost             |
| `lesson-two-version-frontier-01`         | `two-version-frontier`                    | the-forge        | phantom-flats **(moved)**    |
| `lesson-stale-marshal`                   | `stale-marshal`                           | deadlock-canyon  | deadlock-canyon              |

## P6-03-02 Quiz outcome granularity

Every lesson has a quiz, with a pass mark of 70% (one lesson), 75% (five) or 80% (the other 28). Attempts record each question's answer and whether it was correct (#165). There are two limits:

- **Detail is kept only on the 10 most recent attempts per lesson** (`MAX_DETAILED_ATTEMPTS`). Older attempts keep only their score.
- **Attempts from before #165 have no detail.**

Both count as **unknown**, never as wrong. Levels count **correct answers to individual questions**, not quiz passes: a pass doesn't say which concepts were right. Quiz attempts don't record a content version, so no rule depends on one.

## P6-03-03 Challenge verification

There are 20 challenges, and the runner executes and grades all of them. Attempts record an outcome for each test. A test missing from an attempt didn't run, so it's unknown.

Three challenges are **optional warm-ups** (`duplicate-writes`, `distributed-systems-failure-recovery-01` and `deadlines-and-concurrency`). Their tests are never part of a definition (#158).

An accepted attempt (`passed`) is recorded separately from its tests. Q-FG-001 uses it (#372, item 5, approved). Challenge attempts don't record a content version either.

## P6-03-04 Lab assertion IDs

There are 11 labs, one per lesson, and each has 2–4 **goals**. Lab runs save each goal's outcome (`met`, `not-met`, `no-data` or `not-evaluated`) and the lab's model version. Only **completed** runs count.

Five labs also define **assertions**, the lab's authored invariants:

- `half-open-stampede`: 4;
- `phantom-post`: 3;
- `posse-stays-together`: 3;
- `poisoned-dispatch`: 3;
- `retry-stampede`: 2.

`silent-outpost` defines 2 that repeat its goals.

The records panel re-executes assertions from a downloaded run record. Since #117, every saved lab run also records each assertion's outcome, judged by re-executing the run when it finishes (#372, item 3). Runs saved before that have none, which counts as unknown. Like quiz answers, only the 10 most recent runs per lab keep these outcomes. Q-BR-001 and Q-XT-001 use them once the evidence adapters (#117) read them.

## P6-03-05 Comparison availability

The lab's records panel compares a baseline record with the current run (ticket 105). It holds at most two records, in memory, and **saves nothing**. So no comparison is evidence today.

#372 item 4 (approved) **derives** a controlled comparison from the saved run history: two completed runs of the same lab, model version, seed and **workload**, with different settings, where the earlier run missed a goal and the later one met them all. The workload is a fingerprint of the faults the run ran, saved with each run since #117. Without it, a switch from an outage to the healthy baseline would look like a fix. Only the 10 most recent runs per lab keep it, so comparisons come from those runs.

## P6-03-06 Expedition scope

There is one Phase 6 expedition, _The Land Office Rush_ (`land-office`). It has 4 stages and 15 runner-graded tests, 4 of them hidden, each mapped to competencies in `src/content/expeditions/concepts.ts`. Its runs record a content fingerprint and per-test outcomes. Its tests count as **practical** evidence (#246), and it recommends 5 lessons.

## P6-03-07, P6-03-08 Competencies and their evidence

There are 18 territory competencies and 6 cross-territory ones, with the ids, titles and domains of the kit's inventory (`concepts.ts`, ADR 0004 §5). Counts come from the concept map:

| Id      | Competency                    | Introducing lessons | Quiz items | Practical items | Practical activities               | Demonstrated possible |
| ------- | ----------------------------- | ------------------- | ---------- | --------------- | ---------------------------------- | --------------------- |
| C-BR-01 | Circuit breaker behavior      | 3                   | 4 in 2     | 8               | 2 challenges, 1 lab                | yes                   |
| C-BR-02 | Graceful degradation          | 1                   | 11 in 6    | 1 (1 warm-up)   | 1 challenge                        | **no**                |
| C-BR-03 | Recovery verification         | 3                   | 3 in 3     | 9               | 1 challenge, 1 expedition, 2 labs  | yes                   |
| C-PF-01 | Idempotency                   | 5                   | 16 in 8    | 17 (5 warm-up)  | 4 challenges, 1 expedition, 3 labs | yes                   |
| C-PF-02 | Transaction safety            | 4                   | 13 in 11   | 10 (1 warm-up)  | 4 challenges, 1 expedition, 1 lab  | yes                   |
| C-PF-03 | Consistency guarantees        | 7                   | 21 in 13   | 7               | 3 challenges, 1 expedition         | yes                   |
| C-DC-01 | Structured concurrency        | 1                   | 11 in 8    | 3               | 1 challenge, 1 lab                 | yes                   |
| C-DC-02 | Cancellation                  | 3                   | 12 in 10   | 5 (2 warm-up)   | 4 challenges, 1 lab                | yes                   |
| C-DC-03 | Contention and race analysis  | 5                   | 16 in 11   | 21 (1 warm-up)  | 8 challenges, 1 expedition, 3 labs | yes                   |
| C-SB-01 | Retry and backoff policies    | 3                   | 10 in 8    | 2 (6 warm-up)   | 1 lab                              | **no**                |
| C-SB-02 | Timeout management            | 3                   | 9 in 8     | 4 (3 warm-up)   | 3 challenges, 1 expedition         | yes                   |
| C-SB-03 | Delivery semantics            | 5                   | 12 in 6    | 8               | 3 challenges, 1 expedition, 2 labs | yes                   |
| C-LO-01 | Metrics interpretation        | 2                   | 5 in 3     | 10              | 2 challenges, 4 labs               | yes                   |
| C-LO-02 | Trace and log correlation     | 3                   | 7 in 6     | 6               | 1 challenge                        | **no**                |
| C-LO-03 | Incident diagnosis            | 3*                  | 3 in 3     | 3               | 1 challenge, 1 lab                 | yes                   |
| C-FG-01 | Asynchronous programming      | 1                   | 15 in 11   | 5               | 3 challenges, 1 expedition         | yes                   |
| C-FG-02 | Runtime behavior              | 1                   | 21 in 16   | 5               | 1 challenge                        | **no**                |
| C-FG-03 | Automated testing             | 1                   | 15 in 15   | 4               | 1 challenge, 1 expedition          | yes                   |
| C-XT-01 | Fault modeling                | 3                   | 4 in 4     | 1 (2 warm-up)   | 1 expedition                       | **no**                |
| C-XT-02 | Invariant design              | 1                   | 8 in 6     | 18              | 5 challenges, 1 expedition, 2 labs | yes                   |
| C-XT-03 | Reproducible experimentation  | 1                   | 3 in 3     | 1               | 1 challenge                        | **no**                |
| C-XT-04 | Mitigation evaluation         | 8                   | 17 in 10   | 19              | 5 challenges, 6 labs               | yes                   |
| C-XT-05 | Distributed failure diagnosis | 5*                  | 5 in 5     | 1               | 1 challenge                        | **no**                |
| C-XT-06 | Reliability test design       | 2                   | 6 in 6     | 5 (1 warm-up)   | 5 challenges                       | yes                   |

\* No lesson lists it as a primary concept, so the lessons whose quizzes assess it stand in (#372, item 1).

The kit's candidate lessons are kept where the concept map agrees with them. Four pairings don't agree, and the concept map wins (#372, item 6):

- C-FG-01 with `taskgroup`;
- C-XT-01 with `distributed-systems-failure-recovery-01`;
- C-XT-03 with `testing-assumptions`;
- C-XT-05 with `green-dashboard`.

No competency depends on another, so the dependency graph is empty, as the gate found (P6-01-08).

## P6-03-09 Cumulative levels

There are four descriptive levels. "Not yet assessed" is the absence of all four, and there are no scores. Each competency lists its own items for each level:

| Level        | Requires                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Introduced   | A completed lesson that teaches it. Completion is participation, so it counts only here.                                        |
| Assessed     | Correct answers to at least 3 of its quiz questions, across at least 2 lessons.                                                 |
| Applied      | At least one of its practical items: a passed challenge test, a met lab goal from a completed run, or a passed expedition test. |
| Demonstrated | Practical items from at least 2 different activities. An activity is a lesson's challenge, a lab, or the expedition.            |

A learner holds the highest level for which that level and every level below it are met (the kit's evaluation contract). The Assessed check counts the same answers twice, once for the number of questions and once for the number of lessons, and the definition says so explicitly with `reuseEvidence`.

## P6-03-10 The seven qualifications

Each qualification requires all of its kit-listed competencies at **Applied** or above, plus practical evidence, never a weaker substitute:

| Qualification                                      | Practical evidence                                                                                                             | Obtainable now?                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Q-BR-001 Resilience Engineering                    | `half-open-stampede` with all goals met; the probe-bound assertion held; a controlled comparison                               | **No**: assertions aren't saved (#372, items 3 and 4) |
| Q-PF-001 Data Integrity Engineering                | `phantom-post` with all goals met: one row per request, and replays get the original answer                                    | Yes                                                   |
| Q-DC-001 Concurrency Engineering                   | `posse-stays-together` with all goals met (modeled), plus one runner-executed cancellation test (real Python), as the kit asks | Yes                                                   |
| Q-SB-001 Distributed Communications                | `retry-stampede` with all goals met: a bounded peak and bounded attempts                                                       | Yes                                                   |
| Q-LO-001 Observability & Diagnostics               | `silent-outpost` with all goals met: objectives restored after the fix                                                         | Yes                                                   |
| Q-FG-001 Python Systems Engineering                | accepted `to-thread` and `context-vars` challenges, in place of the kit's `poisoned-dispatch`                                  | Yes (#372 item 5, approved)                           |
| Q-XT-001 Distributed Systems Reliability & Testing | the three labs above, each with all goals met; a controlled comparison; every assertion of the three labs held                 | **No**: assertions aren't saved (#372, items 3 and 4) |

Q-BR-001's C-BR-02 is now obtainable at Applied, through the `cache-creek` challenge's `cache_creek_failure_not_cached` test (a failed load isn't cached), its only practical item. The gate's concern (P6-01-07) applied to the kit's practical evidence alone.

## P6-03-11 Unavailable definitions

- **Demonstrated** is unavailable for seven competencies: C-BR-02, C-SB-01, C-LO-02, C-FG-02, C-XT-01, C-XT-03 and C-XT-05. Each has practical work in only one activity. The definitions mark them `unavailable` with the reason, so they show as insufficient evidence until new practical content arrives (#188).
- **Lab assertions and comparisons** aren't evidence yet (P6-03-04 and -05), so Q-BR-001 and Q-XT-001 can't be earned today.
- **Version-specific rules** aren't possible for quizzes and challenges, because their attempts record no content version. The definitions use none.

## P6-03-12 The inventory

- **`src/passport/definitions/`:** 24 competency definitions and 7 qualification definitions, all version 1 and **draft**, with their types.
- **`definitions.test.ts`:** checks the definitions against the content:
  - every item exists;
  - no warm-up is used;
  - each level uses only its own competency's evidence, of the right kind;
  - no threshold exceeds what the content can supply;
  - Demonstrated is unavailable exactly where there are fewer than two activities;
  - the kit's titles and competency lists are matched;
  - rule ids are unique, and the depth and size budgets hold.

A content change that breaks a definition fails the test. The fix is a new definition version, never an edit to a published one.

#372 is approved. Publication waits on the owner's sign-off. The evaluator (#118) is tested with missing, failed, imported, invalidated and successful evidence; see [phase6-evaluator.md](phase6-evaluator.md).
