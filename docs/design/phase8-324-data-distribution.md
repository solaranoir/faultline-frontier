# Issue 324: Redundancy Is Not Resilience, split into six lessons

Brief: `refactors/data-distribution-and-repair.md`. Stacked on #417 (issue 334).

## Decisions (confirmed by the owner, 2026-12-24)

- **Structure:** five new lessons plus a cumulative recovery lesson. `data-distribution-and-repair` keeps its slug and IDs as the recovery lesson. The AsyncMock section is folded into the two async lessons rather than kept as its own section.
- **Grading:** every new lesson has a graded challenge. The recovery lab is a required graded challenge.
- **Placement:** the new lessons go at 54–58 and recovery stays at 59. The ready count goes from 53 to 59.
- **Extensions:**
  - Tombstones are taught and graded in *The Missing Dispatches*.
  - Interrupted repair and a membership change form an optional, ungraded section of the recovery lab, with local tests. A module has only one challenge slot.
- **Later approvals (2026-12-24):**
  - regenerate `registry-baseline.json` and the golden bounty schedule;
  - raise the budgets to 1,300 KB and 6,800 rows;
  - add the five art requests to #407.

## Original inventory

One 55-minute advanced lesson, `lesson-data-distribution-and-repair-01` (v1), from Daily Engineering Brief Edition 9. It had six sections:

1. consistent hashing;
2. anti-entropy;
3. partial failures;
4. `AsyncExitStack`;
5. `functools.cached_property`;
6. AsyncMock assertions.

It also had a 10-minute ungraded replication lab, a five-step simulation and a seven-question quiz.

## Original-to-revised content mapping

| Original section | Now |
| --- | --- |
| 1. Consistent hashing, the 10,000-key experiment, the balance callout | *The Fifth Outpost* (54), sections 1–3 and the Place the Keys challenge |
| 2. Anti-entropy, the conflict callout | *The Missing Dispatches* (55), with tombstones added, and the Repair the Dispatches challenge |
| 3. Partial failures | *An Incomplete Signal* (56), rebuilt around a completeness contract, and the Report What's Missing challenge |
| 4. `AsyncExitStack` | *Close Every Gate* (57) and its challenge |
| 5. `cached_property`, the 3.12 lock warning | *Yesterday's Coordinates* (58) and its challenge |
| 6. AsyncMock assertions | Await assertions in 56 (provider mocks) and 57 (cleanup callbacks); the called-vs-awaited demo is in 56 |
| 10-minute lab | *Redundancy Is Not Resilience: Proving Replica Recovery* (59) and the required Recover the Replicas challenge, plus the optional interrupted-repair extension |

Quiz keys moved with their topics. The seven old keys and their new lessons:

- `ring-moves`, `builtin-hash` and `vnodes` moved to fifth-outpost;
- `anti-entropy` moved to missing-dispatches;
- `partial` and `awaited` moved to incomplete-signal;
- `exit-stack` moved to close-every-gate.

They are renamed in place in the competency rules.

## New and modified lesson identifiers

| # | Slug | Lesson ID | Title | Challenge | Minutes |
| --- | --- | --- | --- | --- | --- |
| 54 | `fifth-outpost` | `lesson-fifth-outpost` | The Fifth Outpost: Consistent Hashing and Data Placement | `challenge-place-the-keys` | 30 |
| 55 | `missing-dispatches` | `lesson-missing-dispatches` | The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair | `challenge-repair-the-dispatches` | 35 |
| 56 | `incomplete-signal` | `lesson-incomplete-signal` | An Incomplete Signal: Partial Results and Completeness Contracts | `challenge-report-whats-missing` | 30 |
| 57 | `close-every-gate` | `lesson-close-every-gate` | Close Every Gate: Dynamic Async Resource Management with AsyncExitStack | `challenge-close-every-gate` | 30 |
| 58 | `yesterdays-coordinates` | `lesson-yesterdays-coordinates` | Yesterday's Coordinates: Cached Properties, Derived State, and Invalidation | `challenge-yesterdays-coordinates` | 25 |
| 59 | `data-distribution-and-repair` | `lesson-data-distribution-and-repair-01` (v2) | Redundancy Is Not Resilience: Proving Replica Recovery | `challenge-recover-the-replicas` | 35 |

- **Simulation and quiz IDs:** each new lesson's are `sim-<slug>` and `quiz-<slug>`. Lesson 59 keeps `sim-data-distribution-and-repair-01` and `quiz-data-distribution-and-repair-01`.
- **Categories:**
  - 54, 55, 56 and 59 are distributed-systems.
  - 57 and 58 are python.
- **Slug similarity:** `missing-dispatches` (55) is one letter away from issue 330's `missing-dispatch` (*The Missing Dispatch*, about absent and empty values). Both are valid and distinct, but a rename is cheap now if the owner prefers.

## Updated learning objectives

**The Fifth Outpost**
- Distinguish partitioning from replication, and explain why modulo placement moves most keys.
- Define ring ownership exactly: deterministic positions, the first point at or after a key, wraparound, and one owner for a collision.
- Measure movement and balance with and without virtual nodes, reproducing the 10,000-key experiment.
- Separate logical ownership changes from data migration and from temporary unavailability.
- Test placement with invariants.

**The Missing Dispatches**
- Explain divergence.
- Compare replicas with bucket digests over an unambiguous serialization, and state the local and network costs.
- Repair missing and stale records under a stated version order: count repairs and report same-version conflicts.
- Use tombstones, and show how purging them too early resurrects data.
- Test detection, repair, idempotence, conflicts and convergence.

**An Incomplete Signal**
- Take the expected sources from the contract.
- Report every source as present or missing with a reason.
- Handle expected failures without swallowing cancellation or bugs, and explain `gather`'s behaviour.
- Apply per-provider timeouts under an overall deadline.
- Define the all-failed policy.
- Assert awaits with AsyncMock.

**Close Every Gate**
- Enter a runtime number of resources and callbacks on one stack.
- Predict cleanup order, and separate failed acquisition from cleanup of earlier resources.
- Show that work failure, cancellation and a failing close still close everything.
- Transfer ownership with `pop_all()`.
- Test with fakes and AsyncMock.

**Yesterday's Coordinates**
- Explain lazy, per-instance caching in `__dict__`.
- Invalidate on every input change, and copy mutable inputs.
- Show that failed calculations aren't cached and that instances cache independently.
- Explain the 3.12 lock removal and protect a run-once computation.
- Compare `cached_property` with `property`, `lru_cache` and external caches.

**Proving Replica Recovery**
- Specify a recovery contract.
- Explain why a passing demo isn't a proof.
- Test the full failure matrix.
- Extend repair to survive interruption and a membership change, stating the assumptions.

## Technical corrections completed

**Ring**
- The original used `bisect.bisect`, so a key that hashed exactly onto a point went to the next node.
- The ring now uses `bisect_left`:
  - an exact match belongs to that point;
  - keys past the top wrap around;
  - positions that collide are ordered by (position, node name), so one owner is defined.
- **Validation:**
  - node names must be non-empty, unique and free of the vnode separator;
  - the vnode count must be a positive integer.
- **Tests:**
  - removal is tested as well as addition;
  - balance is bounded, and a preference list of distinct nodes is added.
- The lesson separates three things: a change of owner, the data migration it implies, and a node that is only down, which changes no owners.
- The 10,000-key figures are reproduced unchanged: 1,673 moves on the ring and 8,061 with modulo. The balance figures are 758 / 2,385 / 3,230 / 3,627 with one point per node, and 2,394–2,632 with 100 vnodes.

**Anti-entropy**
- The digest used `f"{key}={data[key]}"`, which is ambiguous: a key containing `=` can make two different stores encode identically. Digests are now over canonical JSON of `[key, version, value]`.
- Missing records used to be treated as version 0 with an empty value, and deletes couldn't be represented. A missing record is now explicit, and a delete is a tombstone.
- A conflict used to raise halfway through repair, leaving it partly done. Conflicts are now collected and reported, and every other key is still repaired.
- Repair counts copies written. The lesson states local scan cost (every record is hashed) against network cost (16 digests, then only the suspect buckets).
- The digest scheme is described as a simplified, one-level, Merkle-inspired comparison, not as a Merkle tree.

**Partial results**
- The expected sources were whatever providers were passed in, so an unconfigured source vanished silently. They now come from the contract, and a missing provider is reported as `not-configured`.
- Only `TimeoutError` was handled, so any provider error aborted the whole response through `gather`. Expected failures are now `timeout`, `error`, `invalid`, `stale` and `deadline`. Programming errors and cancellation propagate.
- An overall deadline caps the per-provider timeouts.
- If every source fails, the result is an error (`NoSourcesError`), not an empty "incomplete" response.
- The forecast uses a TaskGroup, and the lesson explains `gather`'s exception behaviour.

**AsyncExitStack**
- The lesson now covers:
  - callbacks, and their order relative to contexts;
  - failure in work, cancellation and a failing `__aexit__`, with the exception each one surfaces;
  - `pop_all()` for handing resources to a caller.
- The fakes log a deterministic lifecycle, and AsyncMock checks the awaited callback.

**cached_property**
- The original example converted a number between units, which hid the real hazards. A route over waypoints now shows:
  - stale values after input changes, and invalidation by `__dict__.pop`;
  - a mutable list changed behind the object's back;
  - a failed calculation not being cached;
  - instances caching independently;
  - `__slots__` raising `TypeError`;
  - `lru_cache` on methods keeping instances alive.
- The Python 3.12 lock warning is kept, and is shown with a barrier so the duplicate run is deterministic.

**AsyncMock**
- The recap credited *Recovery Is the Normal Path* (sagas), which doesn't teach AsyncMock. The await assertions are now taught where they are used.

## Simulation and quiz changes

| Lesson | Simulation steps | Quiz |
| --- | --- | --- |
| 54 | modulo, ring, edges, balance, outage | ring-moves, builtin-hash, vnodes, exact-match, invariant, outage (6) |
| 55 | outage, anti-entropy, conflict, resurrect, purge | anti-entropy, digests, serialization, tombstone, purge (5) |
| 56 | partial, unconfigured, stale, bug, none | partial, expected-sources, gather, bug, awaited (5) |
| 57 | success, refused, work-fails, cancelled, close-fails | exit-stack, callback-order, cleanup-failure, cancellation, pop-all (5) |
| 58 | cached, stale, shared-list, failed, threads | storage, invalidation, mutable-input, failed-calculation, threads (5) |
| 59 | outage, refused, recover, conflict, converged | demo-vs-proof, acceptance, repair-count, tombstones, convergence, idempotence (6) |

- **Simulation metrics:** every metric is a measured number, matching the lesson code.
- **Edition 9:** the brief-modules record still lists five steps for it. Its question count changes from 7 to 6.
- **Grading:** none of the existing challenges changes.

## Sample lab changes

- The 10-minute free-form lab is replaced by six graded challenges. Each has 8–10 tests worth 100 points.
- Every challenge was checked against deliberately flawed solutions (`services/runner/tests/test_distribution_controls.py`, 101 controls). For each flaw, a named test must fail.

| Challenge | Tests | Flaws rejected |
| --- | --- | --- |
| Place the Keys | 8 | 18 |
| Repair the Dispatches | 8 | 15 |
| Report What's Missing | 9 | 17 |
| Close Every Gate | 8 | 15 |
| Yesterday's Coordinates | 8 | 18 |
| Recover the Replicas | 10 | 20 |

- **Timing-sensitive tests:** for these, the reference runs were repeated:
  - Report What's Missing: 10 of 10 stable;
  - Yesterday's Coordinates: 8 of 8 stable;
  - the Close Every Gate starter is bounded by a 2-second timeout so that it can't hang.
- **Recover the Replicas contract:**
  - a refused write applies nothing and consumes no version;
  - recovery alone repairs nothing;
  - repair counts stale and missing copies separately and reports conflicts;
  - convergence requires every replica to be up and identical.
- **Optional extension:** interrupted repair and a membership change, ungraded, with local tests.

## Tests executed and results

All run locally on the branch:

| Suite | Result |
| --- | --- |
| Runner pytest | 668 passed, 57 skipped, 1 xfailed |
| Runner ruff check and format | clean |
| Challenge flaw checks (`flawrun`, all six) | reference passes, starter fails every test, every flaw caught by its named test |
| `tsc -b` and ESLint | clean |
| `npm run build` | succeeds |
| vitest | 128 files, 3,515 tests passed |
| Playwright, desktop project | 979 passed, 1 skipped, 1 failed, then fixed |
| Lesson example files | 46 tests passed across the six lessons |

- **Runner skips and xfail:** the skips need the sandbox image or Docker. The xfail is issue 330's known dedupe gap.
- **Playwright specs run:** atlas-journey, diagrams, home-catalog, field-manual-qa, accessibility and learner-journey.
- **The Playwright failure:** Breaker Ridge's count is now 13 missions. After the fix, atlas-journey passed 15 of 15.
- **Measured budgets:** a worst-case year is 1,194.6 KB of progress and 6,395 first-sync rows, against the new budgets of 1,300 KB and 6,800 rows.
- **Visual baselines:** Docker is down here. Any visual diffs, such as a bounty-board daily pick changed by catalog v15, come from CI and need owner approval before the baselines are replaced.

## Navigation and prerequisite changes

- **Prerequisites of the new lessons:**

| Lesson | Prerequisites |
| --- | --- |
| 54 | *Copies Have Obligations*, *Find the Counterexample* |
| 55 | *Copies Have Obligations*, *The Late Dispatch*, *The Fifth Outpost* |
| 56 | *Fail Closed or Degrade Gracefully?*, *Last Dispatch*, *The Treaty* |
| 57 | *TaskGroup*, *Leave No Trace*, *No Taking It Back* |
| 58 | *Carved in Stone*, *The Gatekeeper*, *Yesterday's Orders* |
| 59 | *The Missing Dispatches*, *Copies Have Obligations*, *The Fifth Outpost* |

- **References repointed in other lessons:**
  - *Test the Assumptions* now requires *The Fifth Outpost* and *The Missing Dispatches* instead of the retired title, and its read-repair section cites *The Missing Dispatches*.
  - *The Vanishing Checkpoint* and *The Phantom Commit* credit *Close Every Gate* for AsyncExitStack.
  - *The Half-Open Stampede* credits *The Missing Dispatches* for refusing to guess on version ties.
- **Field Reference:**
  - consistent-hashing, anti-entropy and autospec now link to the new lessons;
  - the hashing snippet now uses `bisect_left`;
  - three entries are new: completeness-contract, exit-stack and cached-property.
- **Diagrams:**
  - The hash-ring diagram was re-reviewed against *The Fifth Outpost*.
  - Five diagrams are new: digest-exchange, completeness-report, exit-stack-unwind, stale-cached-value and recovery-cycle.
  - The presentation places one diagram in each lesson.
- **Atlas:**
  - five new destinations are placed (Phantom Flats ×2, Breaker Ridge, The Forge ×2), and the territory cartography is regenerated;
  - the directory shows 88 destinations;
  - pending-art entries are added.
- **Bounty catalog v15:**
  - a quiz and a challenge bounty for each new lesson, plus a recovery challenge;
  - "Ring Mender" keeps its name;
  - *Test the Assumptions* requires the hashing and repair lessons.
- **Release:** ready count 59. The first held-back lesson is now *Test the Assumptions*.

## Estimated learner duration per lesson

| Lesson | Lesson time | Lab time |
| --- | --- | --- |
| 54 | 30 min | 20 min |
| 55 | 35 min | 25 min |
| 56 | 30 min | 20 min |
| 57 | 30 min | 20 min |
| 58 | 25 min | 15 min |
| 59 | 35 min | 25 min, plus the optional extension |

In total, 185 minutes replace the original 55.

## Remaining limitations, deferred extensions, and decisions requiring approval

**Approved and done:**
- `registry-baseline.json` and the golden bounty schedule are regenerated for catalog v15;
- the budgets are raised to 1,300 KB and 6,800 rows, with ADR 0004 updated;
- five art requests are added to #407, now 29 images, with a new Batch F for Breaker Ridge.

**Still needs a decision:**
- Visual baselines, if CI shows diffs.
- Optionally, the `missing-dispatches` slug, given how close it is to `missing-dispatch`.

**Limitations and deferred work:**
- **Recovery extension:** interrupted repair and membership change are ungraded, with local tests only, because a module has one challenge slot.
- **Simulated cluster:**
  - the replication model is in memory and single-process;
  - versions are per-key counters allocated by the coordinator, with no clocks;
  - conflicts are reported, never resolved.
- **Digests:** they are one level deep. The lesson points to full Merkle trees as the way to cut the local scan cost, but doesn't build one.
- **Art:** the five new lessons show their family images until the #407 art is approved.
- **Grading:** none of the existing challenges changes. Issue 330's dedupe gap is untouched.
