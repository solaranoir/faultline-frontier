# Issue 334: Copies Have Obligations, split into six lessons

Brief: `refactors/replication-and-quorums.md`. Stacked on #416 (issue 337).

## Decisions (confirmed by the owner, 2026-12-23)

- **Structure, six lessons:** quorum reads and writes, replication lag, linearizability, `asyncio.Condition`, weak references and parametrized fixtures each get their own lesson.
- **Replicated store, three graded stages:** the store is built across the first three lessons as three graded challenges: quorum, lag and history audit.
- **Python lessons, graded:** the Condition, weakref and fixtures lessons each get a graded challenge.
- **Placement:** quorums keep the slug `replication-and-quorums` at 48. The new lessons follow at 49–53, and the ready count goes from 47 to 53.
- **Later approvals (2026-12-24):**
  - regenerate `registry-baseline.json` and the golden bounty schedule;
  - raise the budgets to 1,200 KB and 6,200 rows;
  - add the five art requests to #407.

## Original inventory

One 60-minute advanced lesson, `lesson-replication-and-quorums-01` (v1), with no challenge. It had six short sections:
1. quorum reads and writes;
2. replication lag;
3. linearizability testing;
4. `asyncio.Condition`;
5. `weakref`;
6. parametrized fixtures.

It also had a five-step simulation and a seven-question quiz.

## Problems found

- **Quorums:** replicas compared stored tuples, so a version tie was decided by comparing the payload strings. A write that failed its quorum was described as if it had been undone, but the replicas that applied it still held it. The lesson implied that R + W > N gives linearizability.
- **Lag:** there was no model to drive. Out-of-order delivery wasn't shown, and "read from the primary for a fixed window" was presented as a guarantee rather than a mitigation.
- **Linearizability:** the checker's cost and scope weren't stated (it is factorial in history length, and covers only completed operations on one register). Knossos and Elle were described as if they did the same job.
- **Condition:** the example test used `asyncio.sleep(0)` to "let waiters run", which proves nothing about whether they rechecked their predicate.
- **weakref:** the lesson implied that collecting an object cleans up its resources.
- **Fixtures:** SQLite connections were never closed, and the contract suite had no teardown.
- **Prerequisite:** the lesson cited "Out of Time: Deadlines, Consistency, and Concurrency Limits", a title retired in issue 325. It now cites *Word Travels Slow* and *Two Clerks, One Ledger*.

## New inventory

| # | Slug | Title | Challenge | Minutes |
| --- | --- | --- | --- | --- |
| 48 | `replication-and-quorums` (v2) | Copies Have Obligations: Quorum Reads and Writes | `challenge-establish-the-quorum` | 35 |
| 49 | `late-dispatch` | The Late Dispatch: Replication Lag and Read Consistency | `challenge-missing-update` | 35 |
| 50 | `one-truth-many-copies` | One Truth, Many Copies: Testing Linearizability | `challenge-audit-the-register` | 35 |
| 51 | `wait-for-the-signal` | Wait for the Signal: Coordinating Tasks with asyncio.Condition | `challenge-wait-for-the-signal` | 30 |
| 52 | `ghosts-in-the-registry` | Ghosts in the Registry: Weak References and Object Ownership | `challenge-ghosts-in-the-registry` | 25 |
| 53 | `one-contract` | One Contract, Many Implementations: Parametrized Fixtures | `challenge-one-contract` | 30 |

## Migration map

| Old content | New home |
| --- | --- |
| Section 1, quorums | `replication-and-quorums` v2 and stage 1 |
| Section 2, replication lag | `late-dispatch` and stage 2 |
| Section 3, linearizability | `one-truth-many-copies` and stage 3 |
| Section 4, `asyncio.Condition` | `wait-for-the-signal` |
| Section 5, `weakref` | `ghosts-in-the-registry` |
| Section 6, parametrized fixtures | `one-contract` |

Quiz keys moved, with their competency references renamed in place:
- `lag` → `late-dispatch`;
- `linearizable-history` → `one-truth-many-copies`;
- `condition` → `wait-for-the-signal`;
- `fixtures-weakref` → `one-contract` as `contract-suite` (narrowed to fixtures).

`overlap`, `availability` and `overlap-not-linear` stay, and the quorum quiz gains `partial-write`, `version-tie` and `write-write`.

## Implementation report

### 1. IDs

Unchanged:
- `lesson-replication-and-quorums-01`;
- `sim-replication-and-quorums-01`;
- `quiz-replication-and-quorums-01`;
- slug `replication-and-quorums`.

New:
- lessons: `lesson-late-dispatch`, `lesson-one-truth-many-copies`, `lesson-wait-for-the-signal`, `lesson-ghosts-in-the-registry`, `lesson-one-contract`;
- simulations: `sim-…` with the same slugs;
- quizzes: `quiz-…` with the same slugs;
- challenges: six `challenge-…` IDs, listed in the table above.

### 2. Files

**Created:**
- the five lessons, simulations, quizzes and modules;
- six `src/content/challenges/*.ts` files;
- runner `starter_`, `tests_` and reference files for the six challenges;
- `services/runner/tests/test_replication_controls.py`;
- this document.

**Modified:**
- `replication-and-quorums` lesson, simulation, quiz and module;
- `registry.ts`, `release.ts` (53), `concept-map.ts`, `competencies.ts`;
- `bounties.ts` (v14) and its fingerprint, the golden schedule;
- `diagrams.ts` (five new; `quorum-overlap` re-reviewed), `presentation.ts`;
- `reference.ts`:
  - `quorums` now shows version-only selection and conflicts;
  - `contract-fixture` gains teardown;
  - new `weak-registry` entry;
  - lesson links repointed;
- `placements.json`, four territory SVGs, the Atlas counts and the e2e destination count (83);
- `asset-manifest.json`, `catalog.json`, `registry-baseline.json`;
- `contract/challenges.json`, the budget tests, ADR 0004;
- `App.test.tsx`, `release.test.ts`, `brief-modules.test.ts`, `atlas.test.ts`, `bounties.test.ts`.

**Retired:** nothing. The old combined content is replaced in place.

### 3. Corrections

- **Quorums:** the newest copy is chosen by version alone. Equal versions with different values raise a conflict. A failed quorum write stays applied where it landed, and a later read may return it. Overlap is shown allowing a new-old inversion. Multi-writer quorum registers (ABD) need no consensus; consensus is needed only beyond plain registers, such as compare-and-set or membership changes.
- **Lag:** a deterministic model with four kinds of lag. Updates are applied strictly in LSN order. Monotonic reads are kept with a per-client barrier. A fixed primary-read window is taught as a mitigation with a counterexample.
- **Linearizability:** the checker's factorial cost and its scope are stated, and passing histories are treated as evidence, not proof. Knossos checks linearizability of histories; Elle checks transactional isolation from dependency cycles.
- **Condition:** tests wait on facts (a second condition counts predicate checks), with timeouts, never `sleep(0)`. A waiter that calls `wait()` once instead of looping now fails three tests rather than hanging.
- **weakref:** reclamation is not cleanup. Owners close resources explicitly, and a registry dereferences once and checks for `None`. `weakref.finalize` runs at exit by default.
- **Fixtures:** yield fixtures close every connection, even when the test fails. A deliberately defective fake is caught by the shared contract.

### 4. Simulations, quizzes and labs

- Every lesson has a five-step simulation. The quorum simulation keeps its ID with rewritten steps, now using N = 5.
- The quizzes have 6, 5, 6, 5, 5 and 5 questions.
- **Graded challenges, with the size of their test suites:**
  - establish the quorum: 7 tests, 13 flaws caught;
  - missing update: 8 tests, 12 flaws, with a supplied deterministic `Scheduler` and a randomized delivery model;
  - audit the register: 7 tests, 13 flaws;
  - wait for the signal: 9 tests, 13 flaws (passed 8 runs in a row);
  - ghosts in the registry: 7 tests, 10 flaws;
  - one contract: 7 tests, 14 flaws.
- `test_replication_controls.py` keeps all 75 one-edit flaws and checks that each is rejected in CI.

### 5. Replicated-store simulator contracts

- **Stage 1, quorum:**
  - One coordinator assigns versions.
  - The replica list and its order are fixed.
  - A replica that is up applies a write at once and keeps it. A replica that is down neither applies writes nor answers reads.
  - Nothing is durable or linearizable; stage 3 shows why.
- **Stage 2, lag:**
  - One primary commits in LSN order and is never behind.
  - Each replica receives every entry exactly once, after a delay the test chooses, possibly out of order.
  - Nothing is lost or fails, and time moves only through the supplied `Scheduler`.
  - It models lag; it is not a database.
- **Stage 3, audit:**
  - It covers completed, successful operations on one read-write register, timed by the one injected clock.
  - Pending operations are recorded but left out of the history.
  - Passing is evidence, not proof.

### 6. Runtime and dependency findings

- **Sandbox:** the challenge sandbox has only pytest, so every graded test uses the standard library: `asyncio`, `weakref`, `gc` and `sqlite3`.
- **CPython:** the weakref tests call `gc.collect()` before asserting that an entry is gone, so they don't depend on reference-counting timing. The lesson states that collection timing is an implementation detail.
- No new dependencies.

### 7. Example and reference test results

- **Lesson examples:** all pass (12, 11, 8, 7, 8 and 40 tests). The contract example fails exactly 2 of 60 with the tidy fake enabled, as the lesson says.
- **Runner:** 555 passed, 57 skipped, 1 xfailed. Ruff is clean.
- **Front end:**
  - vitest: 3,417 passed in 128 files;
  - `tsc -b`, lint and build are clean;
  - Playwright: the diagrams, atlas-journey, field-manual, proving-grounds, passport, home-catalog and home-qa specs pass.

### 8. Progress and deep-link compatibility

- Lesson, simulation and quiz IDs are kept, so completion records and `/lessons/replication-and-quorums` still resolve.
- Answers stored for the four moved question keys stay on the quorum quiz record and are no longer graded there. The new lessons start fresh.
- The registry baseline was regenerated with approval. Its diff is exactly the new challenge and the question changes.
- A worst-case year now measures 1,113.4 KB of progress and 5,945 sync rows, against new budgets of 1,200 KB and 6,200 rows.

### 9. Limitations and deferred work

- The five new lessons use family fallback art until #407 delivers. *Wait for the Signal* is the first Deadlock Canyon image there.
- The audit checker doesn't model pending writes. The lesson states this scope and calls it a teaching tool, not Knossos.
- `cache-creek` and `controlling-downstream-work` still cite the retired prerequisite "Out of Time: Deadlines, Consistency, and Concurrency Limits". This is out of scope here and needs its own small fix.
- Screenshot baselines will change for the bounty board and home catalog counts. Replacing them needs owner approval.

### 10. Durations

| Lesson | Before | After |
| --- | --- | --- |
| Copies Have Obligations (one lesson) | 60 | 35 |
| The Late Dispatch | — | 35 |
| One Truth, Many Copies | — | 35 |
| Wait for the Signal | — | 30 |
| Ghosts in the Registry | — | 25 |
| One Contract, Many Implementations | — | 30 |
