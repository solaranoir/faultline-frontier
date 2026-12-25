# Issue 343: Test the Assumptions, split into four lessons and a lab

Brief: `refactors/testing-assumptions.md`. Stacked on #419, which lands #415–#418 on `main`.

## Decisions (confirmed by the owner, 2026-12-24)

- **Structure:** as written in the brief. Four new lessons, *The Crowded Claim*, *Rebuilding the Bridge*, *Terms of Entry* and *The Mutant in the Machine*, plus two extensions: *The Missing Dispatches* gains read repair, and *TaskGroup* gains cancellation edge cases. `testing-assumptions` keeps its slug and IDs as the token-bucket lab.
- **Name:** the hot-partitions lesson is *The Crowded Claim* (`crowded-claim`), because *The Overloaded Outpost* is already lesson 71.
- **Grading:**
  - Every new lesson has a graded challenge.
  - Challenges run in the standard-library sandbox, so `Annotated` is graded without FastAPI.
  - The token-bucket lab is a required graded challenge, graded One Contract-style: the learner's checks run against correct and defective implementations.
  - The two extensions add a section and local tests, but no new challenge.
- **Placement:** the new lessons go at 60–63 and the lab at 64. The ready count goes from 59 to 64.
- **Later:** issue 344 (*The Two-Version Frontier*, lesson 76) should extend *Rebuilding the Bridge*, not repeat it.
- **Approved during the work:**
  - `registry-baseline.json` and the golden bounty schedule are regenerated;
  - the budgets go to 1,400 KB and 7,400 rows;
  - four art requests are added to #407.

## Original inventory

One 55-minute lesson, `lesson-testing-assumptions-01` (v1), from Daily Engineering Brief Edition 10. It had six sections:

1. hot partitions;
2. read repair compared with background anti-entropy;
3. zero-downtime migrations;
4. TaskGroup cancellation;
5. `typing.Annotated` with FastAPI;
6. mutation testing.

It also had a 10-minute token-bucket lab whose test bodies were `...`, a five-step simulation and a seven-question quiz.

## 1. Original-to-revised content mapping

| Original section | Now |
| --- | --- |
| 1. Hot partitions, the 47,985-event experiment, salting | *The Crowded Claim* (60) and the Split the Claim challenge |
| 2. Read repair vs anti-entropy | *The Missing Dispatches* (55), new section 4, with a corrected read-repair implementation |
| 3. Zero-downtime migrations | *Rebuilding the Bridge* (61) and the Cross the Bridge challenge |
| 4. TaskGroup cancellation | *TaskGroup* (4), new section 7, with five deterministic edge-case tests |
| 5. `Annotated` and FastAPI | *Terms of Entry* (62) and the Check the Papers challenge |
| 6. Mutation testing | *The Mutant in the Machine* (63) and the Kill the Mutants challenge |
| 10-minute token-bucket lab | *Test the Assumptions: The Token-Bucket Boundary Testing Lab* (64) and the required Test the Bucket challenge |

The seven old quiz keys moved with their topics, and the competency rules rename them in place:

- `hot-workers` and `salting` moved to crowded-claim;
- `repair` moved to missing-dispatches (the question is rewritten);
- `migration` moved to rebuilding-the-bridge;
- `swallow` moved to taskgroup (unchanged);
- `annotated` moved to terms-of-entry;
- `mutation` moved to mutant-in-the-machine.

## 2. New and modified lesson identifiers

| # | Slug | Lesson ID | Title | Challenge | Minutes |
| --- | --- | --- | --- | --- | --- |
| 60 | `crowded-claim` | `lesson-crowded-claim` | The Crowded Claim: Hot Partitions, Workload Skew, and Key Salting | `challenge-split-the-claim` | 30 |
| 61 | `rebuilding-the-bridge` | `lesson-rebuilding-the-bridge` | Rebuilding the Bridge: Expand-Contract Migrations and Rolling Deployment Compatibility | `challenge-cross-the-bridge` | 35 |
| 62 | `terms-of-entry` | `lesson-terms-of-entry` | Terms of Entry: Annotated, Runtime Validation, and API Boundaries | `challenge-check-the-papers` | 30 |
| 63 | `mutant-in-the-machine` | `lesson-mutant-in-the-machine` | The Mutant in the Machine: Mutation Testing and Assertion Effectiveness | `challenge-kill-the-mutants` | 30 |
| 64 | `testing-assumptions` | `lesson-testing-assumptions-01` (v2) | Test the Assumptions: The Token-Bucket Boundary Testing Lab | `challenge-test-the-bucket` (required) | 35 |

- **Simulation and quiz IDs:** each new lesson's are `sim-<slug>` and `quiz-<slug>`. Lesson 64 keeps `sim-testing-assumptions-01` and `quiz-testing-assumptions-01`.
- **Categories:**
  - 60, 61 and 64 are distributed-systems.
  - 62 and 63 are python. 62 is intermediate; the rest are advanced.
- **Modified in place:**
  - `lesson-missing-dispatches` is now v2, 45 minutes (was 35);
  - `lesson-taskgroup` is now v2, 45 minutes (was 35).

## 3. Existing lessons extended

- **The Missing Dispatches**, new section 4, *Read repair, compared*:
  - `read_repair.py` reuses `Record` and `Conflict` from `repair.py`, so both processes share one version policy;
  - `read_with_repair` reports `value`, `found`, `consulted` and `repaired`, and raises `Unavailable` below quorum;
  - `sweep` runs the pairwise repair over every pair;
  - `test_ex4_read_repair.py` has six tests. It keeps the original comparison: reading obs-1 repairs C's copy and leaves obs-2 stale. It adds checks that missing keys aren't invented, down replicas aren't reached, equal-version disagreements raise, tombstones spread, and the sweep reaches keys no read touched.
  - The Debrief is renumbered to 5. The `repair` quiz question is added. No new challenge.
- **TaskGroup**, new section 7, *Cancellation edge cases*. Five tests, every ordering driven by an `asyncio.Event`:
  - external cancellation re-raises `CancelledError`, not an `ExceptionGroup`;
  - a child cancelled before its first step never runs, so neither does its `finally`;
  - cancellation doesn't undo a completed side effect;
  - an `asyncio.create_task` child isn't owned by the group and outlives it;
  - a child that swallows cancellation holds the group open and writes after the failure.
  - The Debrief is renumbered to 8. The `swallow` quiz question is added; the pass mark stays 75%. No new challenge.

## 4. Updated learning objectives

**60. The Crowded Claim**
- Distinguish keys, events, partitions, workers and capacity, and explain why hashing spreads keys but not traffic.
- Use an analytical drain-time model, say what it leaves out, and reproduce the seeded workload experiment.
- Explain the scaling ceiling: workers beyond the partition count sit idle, and more partitions can't split one key.
- Salt a hot key with stable, event-based routing, and account for salt collisions, read fan-out and lost per-key ordering.
- Test routing with invariants and make skew observable.

**61. Rebuilding the Bridge**
- Explain why a migration is safe only if every application version that can run at the same time keeps working at every step.
- Define the authoritative column and the compatible versions for each phase of an expand-contract rename.
- Show how a legacy writer invalidates a backfilled column, and reconcile before cutting reads over.
- Gate each phase on retired writers and verified data, and state which rollbacks remain possible.
- Test the supported application and schema combinations, and name what SQLite-based tests can't show.

**62. Terms of Entry**
- Explain what `Annotated` adds: to Python and type checkers the type is unchanged, and the metadata is for whoever asks for it.
- Read metadata with `get_type_hints(include_extras=True)` and build a small runtime validator from it.
- Distinguish static typing, runtime validation and API documentation as separate consumers of one declaration.
- Test accepted and rejected boundaries, defaults, malformed input and the response content.
- Use FastAPI's `Query` metadata to validate and document a parameter, and know when a framework is available.

**63. The Mutant in the Machine**
- Define mutant, mutation operator, killed, surviving and equivalent mutants, and mutation score.
- Write mutants by hand, then generate them with the `ast` module.
- Triage survivors into missing assertions and equivalent changes, and design an assertion that kills the first kind.
- Explain the limits of coverage and of mutation scores.
- Treat external mutation tools as an option, not a requirement.

**64. Test the Assumptions (lab)**
- Write a behavioural contract for a rate limiter before writing tests for it.
- Test exact boundaries, refill rate, fractional accrual, capacity caps, zero elapsed time and clock regression with an injected clock.
- Show that a suite catches meaningful mutations, and that an unfinished suite can't pass.
- Keep checks to public behaviour, so they hold for any correct implementation.

**Extensions:**
- *The Missing Dispatches* adds: "Compare read repair with background anti-entropy under the same version policy, including read coverage, repair counts and what each leaves stale."
- *TaskGroup* adds: "Test cancellation edge cases: external cancellation, children that never start, side effects that stay done, unowned tasks and swallowed cancellation."

## 5. Technical corrections completed

- **Hot partitions:**
  - The drain function is now named and documented as an analytical model, with its assumptions: one worker per partition, a fixed rate, and no network, batching or rebalancing cost.
  - The original salted by arrival index, so a retried event would land on a different partition. Salting is now by event ID, and a test shows the arrival-order version scattering a retry.
  - Salt collisions are shown, not hidden: the 8 salted keys land on 4 partitions.
  - The cost of salting is stated: read fan-out and lost per-key order. Alternatives are listed.
- **Read repair:**
  - The original wrote an empty record into every replica when no replica held the key. Missing keys now return "not found" and write nothing.
  - Read repair and anti-entropy share one policy: the newest version wins; absent is not version 0; an equal-version disagreement is a conflict, never settled by comparing values.
  - Read coverage is explicit: down replicas are not repaired, and convergence is conditional.
- **Migrations:**
  - The NULL-only backfill defect is demonstrated, then fixed with an `IS NOT` comparison.
  - Each phase now states its authoritative column, and the compatibility matrix is tested as data.
  - Gates check running versions and mismatches before any transaction. A test showed that a gate raising inside `with connection:` rolled back the caller's uncommitted write; the lesson's SQLite-limits callout now mentions this.
  - Rollback limits are explicit: a reverse copy is needed from writes-cut-over, and there is no rollback after contraction.
- **TaskGroup:** every edge-case test uses `Event`s, never sleeps for ordering. All five are stable under `-W error`.
- **Annotated:**
  - The lesson separates three consumers of one declaration: static typing, runtime validation and documentation.
  - Defaults are documented as not validated.
  - Conversion is strict: `"1.5"` is not an int, and neither are NaN or infinity as a float.
  - Tests check the error type and location, not just the status code.
  - The standard-library validator and the FastAPI version are separate examples.
- **Mutation testing:**
  - An equivalent mutant (a clamp's `>=`) is shown and excluded from the score.
  - Any exception counts as a kill.
  - A suite that fails on the original is refused.
  - External tools (mutmut, cosmic-ray) are optional.
- **Lab:**
  - The original `...` test bodies passed on every implementation, so an unwritten suite looked complete. Placeholders now raise `NotImplementedError`.
  - `FakeClock` gained `advance()`.
  - The contract is written out, including clock regression and recovery: only time beyond the latest reading counts.
- **Print clipping:** see section 8.

## 6. Quantitative experiments reproduced

The workload is seeded and synthetic: 100,000 events and about 2,000 callsigns.

- **The hot key:** KK7QEA sends 40,260 events. Its partition, 6, holds 47,985. The other seven partitions hold 6,624 to 8,407 each.
- **Drain time** in the analytical model, at 1,000 events per second:

| Workers | Partitions | Drain time |
| --- | --- | --- |
| 1 | 8 | 100.0 s |
| 2 | 8 | 72.398 s |
| 4 | 8 | 56.392 s |
| 8 | 8 | 47.985 s |
| 16 | 8 | 47.985 s |
| 16 | 16 | 43.787 s |

- **Salting:**
  - by event ID with 8 salts: 28.449 s, against an ideal of 12.5 s, because the salted keys land on partitions [0, 1, 2, 6], four of them on 0;
  - the original's arrival-index salting gave 28.492 s;
  - 4 salts: 27.954 s;
  - 16 partitions with 16 salts: 14.204 s, on 8 effective partitions.
- **Skew** (busiest partition over the mean, seed 11, 20,000 events): 3.81 plain, 2.29 salted.
- **The migration defect:** after a NULL-only backfill and one legacy update, the new column reads -12.5 instead of -20.0. The comparing backfill repairs exactly one row.
- **The lab:** two correct buckets pass all 11 reference checks, and each of the 10 defective buckets fails at least one.

## 7. Simulation and quiz changes

| Lesson | Simulation | Quiz |
| --- | --- | --- |
| 60 | *Everything Passed, Nothing Scaled*, 5 steps: hot, more-workers, more-partitions, salt, retry (the original's first three steps, corrected) | 6 questions; `hot-workers` and `salting` moved; 4 new |
| 61 | *Rolling Deploy During a Column Rename*, 5 steps | 5 questions; `migration` moved; 4 new |
| 62 | *At the Boundary*, 5 steps | 5 questions; `annotated` moved; 4 new |
| 63 | *A Mutant Survives*, 5 steps | 5 questions; `mutation` moved; 4 new |
| 64 | *Everything Passed, Nothing Was Tested*, 5 steps (rewritten for the lab) | 5 new questions |
| 55 | unchanged | `repair` added (6 questions) |
| 4 | unchanged | `swallow` added (5 questions) |

All simulation metrics are numbers. The brief-module test now expects 5 questions for Edition 10.

## 8. Sample lab changes

- **Test the Bucket** (required, graded):
  - `TokenBucket` and `FakeClock` are given.
  - The learner replaces 11 placeholder checks, each `check(make, clock)`.
  - The grader runs the checks on two correct buckets (one with `__slots__` and different internals), which must pass every check, and on 10 defective buckets, each of which must fail at least one check.
  - Points: 10 for the correct buckets passing, then 9 for each defective bucket caught. 77 negative controls in `test_assumptions_controls.py` pin down this behaviour.
- **The four lesson challenges:** each has 8 graded tests. Every scripted flaw is caught by its named test: Split the Claim 14 flaws, Cross the Bridge 18, Check the Papers 19, Kill the Mutants 16, Test the Bucket 10.
- **Print clipping:**
  - The `<pre>` in `CodeBlock` scrolls horizontally, so on paper any line wider than the block is cut off.
  - At US Letter with Chromium's default margins, the code area is 641 px, about 76 characters.
  - Every example file for lessons 55 and 60–64, and the new TaskGroup section, is now wrapped to 76 columns: ruff format, then 14 strings and comments by hand.
  - A print-media survey now finds no clipped blocks in those lessons. Before the change, every code block in them clipped.
  - Older lessons still clip: The Fifth Outpost (4 of 4 blocks) and TaskGroup's older sections (2 of 6).
  - No shared component was changed. A print-only rule in `index.css` (`pre { white-space: pre-wrap }`) would fix every lesson at once, and is left as a decision.

## 9. Tests executed and results

All run locally on the branch:

| Suite | Result |
| --- | --- |
| Runner pytest | 755 passed, 57 skipped, 1 xfailed |
| Runner ruff check and format | clean |
| Challenge flaw checks (`flawrun`, all five) | reference passes, starter fails every test, every flaw caught by its named test |
| Lesson example files | 80 tests passed across lessons 55, 60–64 and the TaskGroup section, also under `-W error` |
| `tsc -b` and ESLint | clean |
| `npm run build` | succeeds |
| vitest | 128 files, 3,588 tests passed |
| Playwright, desktop project | 691 passed, 1 skipped |

- **Runner skips and xfail:** the skips need the sandbox image or Docker. The xfail is issue 330's known dedupe gap.
- **FastAPI example:** `test_ex3_fastapi.py` ran in the runner's virtualenv, which has FastAPI and its TestClient. The project sandbox image isn't built here.
- **Playwright specs run:** diagrams, atlas-journey, field-manual-qa, proving-grounds, home-catalog, home-qa, quality, learner-journey, passport, expedition-gate and bounty-board.
- **Screenshots reviewed:** the two new diagrams and the lab page, at 1280 px and 360 px, in High Noon and Midnight. At 360 px the diagrams scroll inside their focusable box, as designed.
- **Measured budgets:** a worst-case year is 1,261.0 KB of progress and 6,763 first-sync rows. The new budgets are 1,400 KB and 7,400 rows, and ADR 0004 is updated.
- **Visual baselines:** Docker is down here. Any visual diffs, such as cards whose ready state changed, come from CI and need owner approval before the baselines are replaced.

## 10. Grading capability limitations

- **Standard library only:** challenges can't import FastAPI or Pydantic, so Check the Papers grades a hand-built validator. The FastAPI example is local-only.
- **Test the Bucket:**
  - The defective buckets are a fixed set of 10. A suite can catch all 10 and still miss a defect outside the set.
  - Test names reveal what each defective bucket breaks.
  - A check that reads internals fails on the second correct bucket, which is intended, but the grader can't tell that from a wrong check.
- **Kill the Mutants:**
  - The tester has four operators.
  - It has no per-mutant timeout, so a mutant that loops forever hits the 10-second limit for the whole run. The lesson mentions that real tools add timeouts.
- **Cross the Bridge:**
  - It uses one in-memory SQLite connection.
  - Locking, replication lag, long transactions and concurrent backfills are taught but not graded.
- **Split the Claim:** it grades the analytical model only, not a running consumer group.
- **Extensions:** read repair and the TaskGroup edge cases are ungraded, with local tests only, because a module has one challenge slot.

## 11. Navigation and prerequisite changes

- **Prerequisites of the new lessons:**

| Lesson | Prerequisites |
| --- | --- |
| 60 | *The Fifth Outpost*, *Find the Counterexample* |
| 61 | *Terms of the Treaty*, *Two Clerks, One Ledger*, *Leave No Trace* |
| 62 | *Terms of the Treaty*, *The Gatekeeper*, *The Dispatch Manifest* |
| 63 | *Find the Counterexample*, *One Contract, Many Implementations* |
| 64 | *The Mutant in the Machine*, *Find the Counterexample*, *When Clocks Disagree* |

- **References repointed in other lessons:**
  - *The Two-Version Frontier* now requires *Rebuilding the Bridge* instead of the retired title, and credits it for the pattern;
  - *The Fifth Outpost* credits *Rebuilding the Bridge* for migrations and *The Crowded Claim* for hot keys;
  - *Redundancy Is Not Resilience* credits *Rebuilding the Bridge*;
  - *Controlled Demolition* names the three new lessons;
  - *The Half-Open Stampede* credits *TaskGroup* for children that refuse cancellation;
  - *TaskGroup* section 3 points to its own section 7.
- **Field Reference:**
  - structured concurrency and anti-entropy no longer cite the lab;
  - expand-contract cites *Rebuilding the Bridge*;
  - consistent hashing cites *The Crowded Claim*;
  - boundary tests cite lessons 62–64.
- **Diagrams:** two are new and placed by the presentation:
  - `hot-partition`, in 60 after section 1;
  - `expand-contract-phases`, in 61 after section 2.
- **Atlas:**
  - four new destinations are placed: Signal Basin, Phantom Flats and The Forge ×2;
  - the cartography is regenerated, and the directory shows 92 destinations;
  - pending-art entries are added;
  - the evidence for the mutation-testing edge now includes *The Mutant in the Machine*.
- **Routes and seals.** These were my calls; they are easy to reverse.
  - *The Integrity Trail* drops *Test the Assumptions*, which no longer teaches effects. Its seal goes to v3.
  - *The Reliability Engineer's Trail* adds *The Crowded Claim* and *The Mutant in the Machine* before the lab. Its seal goes to v2.
  - `candidates.json` matches both routes.
- **Bounty catalog v16:**
  - a quiz and a challenge bounty for each new lesson, plus the lab challenge, "Bucket Prover";
  - "Assumption Tester" keeps its name;
  - *The Two-Version Frontier* requires *Rebuilding the Bridge*.
- **Release:** ready count 64. The first held-back lesson is now *A Controlled Outcome for Every Message*.

## 12. Estimated learner duration

| Lesson | Lesson time | Lab time |
| --- | --- | --- |
| 60 | 30 min | 20 min |
| 61 | 35 min | 25 min |
| 62 | 30 min | 20 min |
| 63 | 30 min | 20 min |
| 64 | 35 min, including the 35-minute lab | |
| 55, extended | +10 min (now 45) | unchanged |
| 4, extended | +10 min (now 45) | none |

In total, 180 minutes of lesson time replace the original 55.

## Remaining decisions

- Visual baselines, if CI shows diffs.
- Optionally, a print-only `pre-wrap` rule in `index.css`, to stop older lessons clipping on paper.
- Optionally, the route and seal changes above.
