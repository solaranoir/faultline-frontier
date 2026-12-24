# Issue 337: Sagas and Clock Skew, split into five lessons

Brief: `refactors/sagas-and-clock-skew.md`. Stacked on #414 (issue 330).

## Decisions (confirmed by the owner, 2026-12-23)

- **Structure, "5 new + extend 1":** four new lessons (clocks, property-based testing, ParamSpec, TypedDict). Sagas keeps the slug `sagas-and-clock-skew` and its IDs. The brief's sixth topic, patching and AsyncMock, becomes section 10 of *Terms of the Treaty* (`service-contracts`), next to section 9, "The Mock That Lied".
- **Hypothesis, "stdlib challenge":** the lesson teaches Hypothesis with examples run locally. The graded exercise uses only the standard library (seeded operation sequences, a reference model and a hand-written shrinker), so the sandbox gets no new dependency.
- **Type checker, "add mypy to dev deps":** mypy 2.5.0 is pinned in the runner's dev group (`uv.lock`). A test runs it over the lessons' static examples and requires errors on exactly the marked lines.
- **Placement, "same pattern, graded saga":** the new lessons sit right after out-of-order at 43–46, with sagas last at 47. The ready count goes from 42 to 47, and the saga lab becomes a required graded challenge.
- **Later approvals:**
  - regenerate `registry-baseline.json` and the golden bounty schedule;
  - raise the budgets to 1,100 KB and 5,700 rows;
  - add the four art requests to #407.

## Original inventory

One 55-minute lesson, `lesson-sagas-and-clock-skew-01` (v1), with no challenge. It had six short sections:
1. sagas;
2. clock skew, with one Lamport clock and a single-clock deadline;
3. Hypothesis, with bounds-only invariants;
4. ParamSpec;
5. TypedDict;
6. `mock.patch` and AsyncMock.

It also had a TODO-style lab and a seven-question quiz.

## Problems found

- **Sagas:** every failure was treated as definite. Nothing separated a declined call from a lost reply, so the lesson implied that a failed remote call means a failed business operation. Progress lived in memory, and nothing covered failed compensation or recovery.
- **Clocks:** the deadline test used one clock, so it couldn't tell a monotonic deadline from a wall-clock one. Lamport's rules had no send event and no statement that a smaller time doesn't prove causality. There was no way to detect concurrency.
- **Property-based testing:** the properties (`0 <= tokens <= capacity`, time never removes tokens) pass for broken buckets. The quiz's `property` question called that weak invariant "a good property".
- **Typing:** ParamSpec and TypedDict claims were never checked by a type checker. Mixing runnable and deliberately invalid code made that impossible.
- **Field Reference:** the `saga` entry compensated on any `Exception`, and the `hypothesis-properties` entry showed the bounds-only property.
- **Brief requirement found missing:** mypy does not report `obs["signal_db"]` on a `NotRequired` key, even with `--strict` (Pyright does). The TypedDict lesson now says so instead of implying a static error.

## New inventory

| # | Slug | Title | Challenge | Minutes |
| --- | --- | --- | --- | --- |
| 43 | `clocks-disagree` | When Clocks Disagree: Wall, Monotonic, and Logical Time | `challenge-clocks-disagree` | 30 |
| 44 | `find-the-counterexample` | Find the Counterexample: Property-Based Testing | `challenge-find-the-counterexample` | 35 |
| 45 | `preserve-the-contract` | Preserve the Contract: ParamSpec and Typed Decorators | `challenge-preserve-the-contract` | 25 |
| 46 | `dispatch-manifest` | The Dispatch Manifest: TypedDict and Boundary Validation | `challenge-dispatch-manifest` | 25 |
| 47 | `sagas-and-clock-skew` (v2) | Recovery Is the Normal Path: Sagas and Compensating Transactions | `challenge-order-saga` | 40 |
| — | `service-contracts` (v2) | Terms of the Treaty, plus section 10, "Patching without lying" | unchanged | 47 → 57 |

## Migration map

| Old content | New home |
| --- | --- |
| Section 1, sagas, and the lab | `sagas-and-clock-skew` v2, sections 1–5, and the graded order-saga challenge |
| Section 2, clock skew | `clocks-disagree` |
| Section 3, Hypothesis | `find-the-counterexample` |
| Section 4, ParamSpec | `preserve-the-contract` |
| Section 5, TypedDict | `dispatch-manifest` |
| Section 6, `mock.patch` and AsyncMock | `service-contracts` section 10 |

Quiz keys moved, with their competency references renamed in place:
- `monotonic` and `causality` → `clocks-disagree`;
- `property` → `find-the-counterexample` (corrected);
- `typing` → `dispatch-manifest` (narrowed to TypedDict);
- `patch-where` → `service-contracts`.

`saga-order` and `compensation` stay.

## Implementation report

### 1. IDs

Unchanged:
- `lesson-sagas-and-clock-skew-01`;
- `sim-sagas-and-clock-skew-01`;
- `quiz-sagas-and-clock-skew-01`;
- slug `sagas-and-clock-skew`;
- every `service-contracts` ID.

New:
- lessons: `lesson-clocks-disagree`, `lesson-find-the-counterexample`, `lesson-preserve-the-contract`, `lesson-dispatch-manifest`;
- simulations: `sim-…` with the same slugs;
- quizzes: `quiz-…` with the same slugs;
- challenges: five `challenge-…` IDs, including `challenge-order-saga`.

### 2. Files

**Created:**
- the four lessons, simulations, quizzes, modules and challenges;
- `src/content/challenges/order-saga.ts`;
- runner `starter_`, `tests_` and reference files for the five challenges;
- `services/runner/tests/test_sagas_controls.py`;
- `services/runner/tests/test_typing_examples.py`;
- `services/runner/tests/typing_examples/` (three files);
- this document.

**Modified:**
- `sagas-and-clock-skew` lesson, simulation, quiz and module;
- `service-contracts` lesson and quiz;
- `registry.ts`, `release.ts` (47), `concept-map.ts`, `competencies.ts`;
- `bounties.ts` (v13) and its fingerprint, the golden schedule;
- `diagrams.ts` (five new; `saga-compensation` re-reviewed), `presentation.ts`, `reference.ts`;
- `placements.json`, the territory SVGs, the Atlas counts and e2e destination count (78);
- `asset-manifest.json`, `catalog.json`, `registry-baseline.json`;
- `contract/challenges.json`, the budget tests, ADR 0004;
- the runner's `pyproject.toml` (mypy and a ruff exclusion for the typing examples) and `uv.lock`.

**Retired:** nothing. The old combined content is replaced in place.

### 3. Corrections

- **Lamport:** happened-before implies a smaller Lamport time, never the reverse. Sends are events. Vector clocks detect concurrency.
- **Deadlines:** tested by moving the wall and monotonic clocks independently, in both directions.
- **Property-based testing:** bounds-only invariants are shown passing two broken buckets, and are replaced by transition properties and a reference model. The `property` question and the Field Reference entry are corrected.
- **Sagas:** a lost reply is uncertain, not failed. Steps are recorded durably after each call, with stable operation IDs. Failed compensation stops as `stuck` instead of skipping ahead.
- **Field Reference:** `saga` and `hypothesis-properties` are corrected, and the Lamport entry now says what Lamport order doesn't prove.
- **TypedDict:** mypy's gap on `NotRequired` indexing is stated as such.

### 4. Simulations, quizzes and labs

- Each new lesson has a five-step simulation, except `dispatch-manifest`, which has four. Sagas keeps its simulation ID with five rewritten steps.
- The quizzes have 6, 6, 5 and 5 questions; sagas now has 6 and `service-contracts` 8.
- **Graded challenges, with the size of their test suites:**
  - clocks: 7 tests, 11 flaws caught;
  - counterexample: 8 tests, 10 flaws;
  - ParamSpec: 8 tests, 10 flaws;
  - TypedDict: 7 tests, 9 flaws;
  - order saga: 12 tests, 11 flaws, plus 300 generated recovery scripts.
- `test_sagas_controls.py` keeps 41 one-edit flaws and the in-memory saga flaw rejected in CI.
- Writing the saga's generated test found a bug in its own fake. It declined a retry of an operation it had already applied, which a real idempotent service would not do. The fake now replays the original outcome, as the lesson teaches.

### 5. Runtime and dependency findings

- **Sandbox:** the challenge sandbox has only pytest, so no graded test imports Hypothesis or mypy.
- **Hypothesis:** 6.177.3 ran the lesson examples locally. It is not a project dependency.
- **mypy:** 2.5.0, dev group only. The typing examples are excluded from ruff, because reformatting would move the error markers off the lines mypy reports.

### 6. Static and runtime results

- **mypy `--strict`** reports exactly the 9 marked errors (5 ParamSpec, 4 TypedDict) and nothing else. `paramspec_lost.py` reports none by design.
- **Runtime:** the `functools.wraps`, TypedDict-erasure and boundary-validation tests pass separately.

### 7. Progress compatibility

- Lesson, simulation and quiz IDs are kept, so completion records and deep links (`/lessons/sagas-and-clock-skew`) still resolve.
- Answers stored for the five moved question keys stay on the sagas quiz record and are no longer graded there. The new lessons start fresh.
- The registry baseline was regenerated with approval; its diff is exactly the challenge and the question changes.
- A worst-case year now measures 1,034.3 KB of progress and 5,495 sync rows, against new budgets of 1,100 KB and 5,700 rows.

### 8. Limitations

- The approved sagas art still shows "two clocks above a trail", which now suits *When Clocks Disagree* better. It is kept, since its trail still fits the saga.
- The four new lessons use family fallback art until #407 delivers.
- mypy's `NotRequired` indexing gap is taught, not checked: a check would need Pyright, which the owner didn't add.

### 9. Durations

| Lesson | Before | After |
| --- | --- | --- |
| Sagas and clock skew (one lesson) | 55 | — |
| When Clocks Disagree | — | 30 |
| Find the Counterexample | — | 35 |
| Preserve the Contract | — | 25 |
| The Dispatch Manifest | — | 25 |
| Recovery Is the Normal Path | — | 40 |
| Terms of the Treaty | 47 | 57 |
