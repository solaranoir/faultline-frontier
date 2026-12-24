# Issue 330: The Out-of-Order Outpost, refocused

Brief: `refactors/outoforder.md` in the main checkout (not in the repository).

## Decisions (confirmed by the owner, 2026-12-23)

Later the same day the owner also approved regenerating the registry baseline and golden bounty schedule, raising the budgets to 1,000 KB and 5,300 rows, keeping the grader gap as a strict xfail, and adding the art to issue 407.

- **Structure: two new lessons plus one extension.** The Missing Dispatch (reorder buffers and sequence gaps) and Yesterday's Orders (version-aware caching) are new lessons. The event-store contract material ("A Fake That Tells the Truth") becomes section 5 of A Badge Without a Bloodline. `out-of-order` keeps its slug, IDs and Projection challenge.
- **Placement: the same pattern as issues 287 to 326.** The new lessons are trail positions 40 and 41, out-of-order moves to 42, and `READY_LESSON_COUNT` goes from 39 to 42. Out-of-order no longer requires A Controlled Outcome for Every Message (issue 333, position 44, not ready). It now teaches the quarantine rules its challenge grades, and points forward to that lesson.
- **Challenge: grading unchanged.** `Projection.handle()`/`state()`, the six tests, their points and verdicts are as they were. Only the runner's own checks of the grader are stronger. The new lessons get required graded challenges, standard library only.

## Original inventory

- `out-of-order` v1, 40 minutes, 16 blocks: version guards (`naive_apply`/`guarded_apply`), deduplication with `consume()`, a poison-message tip, a heapq `ReorderBuffer`, `lru_cache` on a mutable policy dict, an async `EventStore` Protocol with `InMemoryStore`, `SqliteStore` and `OverwritingFake`, the lab, a bonus reorder-buffer callout, interview and principle.
- Simulation `sim-out-of-order-01`, 5 steps. Quiz `quiz-out-of-order-01`, 6 questions: guard, atomic, crash, poison, heap, cache.
- Challenge `challenge-out-of-order`, 6 tests (5 public, 1 hidden), 100 points.

## Problems found

1. `consume()` was not exception-safe: an error between `BEGIN IMMEDIATE` and `COMMIT` left the transaction open.
2. The heap `ReorderBuffer` stored late copies of released sequence numbers and duplicates of waiting ones. Either sits at `heap[0]` and blocks the stream forever, with no error. Equal sequence numbers fell through to comparing payloads, which raises `TypeError` for dicts.
3. "Cache only what is keyed by version" was both too narrow (bounded staleness and reliable invalidation are also safe) and not enough (a versioned key doesn't stop callers mutating a shared cached dict). The example cached a mutable dict, and its tests shared global cache state with no cleanup.
4. `SqliteStore` stored only `status`, so other payload fields were lost and a payload without `status` raised. `InMemoryStore` kept whole payloads, so the contract tests didn't describe one behaviour. The store was async around blocking `sqlite3` calls, used `INSERT OR IGNORE` (which also hides NOT NULL and CHECK violations), and returned shared mutable dicts.
5. Not distinguished: replacement state, incremental effects and strictly ordered streams; message ID, entity ID, entity version, broker offset and sequence number; statement success (`rowcount`) and committed success; malformed, schema-invalid, stale and transient failures.
6. Missing: stale messages recorded with their message ID, uncertain commits, ID scope and reuse, retention, the limits of exactly-once, tombstones, what a malformed message's identity is, and not acknowledging a failed quarantine.
7. The lesson required issue 333's lesson, which is not ready, while its challenge graded quarantine.

## New inventory

| Position | Slug | Title | Minutes | Challenge |
| --- | --- | --- | --- | --- |
| 11 | `badge-without-bloodline` | A Badge Without a Bloodline (v2, new section 5) | 25 → 35 | unchanged |
| 40 | `missing-dispatch` | The Missing Dispatch: Reorder Buffers and Sequence Gaps | 35 | `challenge-missing-dispatch` (new, required) |
| 41 | `yesterdays-orders` | Yesterday's Orders: Version-Aware Caching | 30 | `challenge-yesterdays-orders` (new, required) |
| 42 | `out-of-order` | The Out-of-Order Outpost: Version Guards, Redelivery, and Quarantine (v2) | 40 → 35 | `challenge-out-of-order`, grading unchanged |

## Migration map

| v1 material | Now |
| --- | --- |
| Version guard (block 2) | out-of-order sections 1–3: event kinds, a readable schema and upsert, permutation, model and interleaving tests |
| `consume()` (block 4) | out-of-order section 4: exception-safe `handle()`, stale messages recorded, ID fingerprints, file-backed reopen |
| Poison tip (block 5) | out-of-order section 5: four failure classes, original body, reason, identity, no ack on failed quarantine |
| heapq buffer (blocks 6–7, 13) | The Missing Dispatch sections 2–5 |
| `lru_cache` (blocks 8–9) | Yesterday's Orders sections 1–5 |
| Protocol and contract (blocks 10–11) | A Badge Without a Bloodline section 5 |
| Quiz `heap`, `cache` | moved to `missing-dispatch/quiz/heap`, `yesterdays-orders/quiz/cache` (renamed in place in the curated assessed lists) |

## Implementation report

### 1. Final lesson organization and consolidation decisions

Out-of-order now covers replacement-state events end to end: version guard, deduplication and quarantine, which is everything its unchanged challenge grades. The reorder buffer moved to its own lesson because strictly ordered streams need waiting, gap timing, recovery and checkpoints, none of which a version guard provides. Caching moved to its own lesson because the corrections (safety conditions, frozen values, current-version discovery, eviction, process scope, async, test isolation) are a Python topic rather than an ordering one. The contract material fits A Badge Without a Bloodline, which already teaches Protocols and test doubles, and the old async store was the wrong example for a lesson about ordering.

### 2. Defects fixed

All seven problems above. Every code block is quoted from a file that was run: `.claude/scratch/l40`, `l41`, `l42` and `l11` in the worktree, 88 passing tests in total, formatted to 88 columns so no block clips.

### 3. Field Manual revisions

- **Out-of-order.** Section 1 separates the three kinds of event, with a test of each. Section 2 has a schema with a CHECK constraint, the upsert with named parameters, and `apply_event` with an explicit transaction that rolls back on `BaseException`. It also covers rowcount versus commit, authoritative version allocation, equal versions, per-entity isolation, tombstones and validation. Tests: all 24 permutations of 4 events, an equal-version test, and 200 random streams checked against an independent model after every event for monotonic versions. Section 3 is a deterministic two-connection interleaving that shows read-then-write losing version 3. Section 4 has `handle()` with a body fingerprint, stale outcomes recorded in the same transaction, and tests for a known rollback, an uncertain commit, a lost acknowledgement across a file reopen, and a reused ID. Section 5 covers quarantine rules and a failed quarantine that is not acknowledged. Section 6 is six threads with their own connections to a temporary file, checking both state and processed accounting.
- **The Missing Dispatch.** Identifier definitions. The broken heap's three failures, as tests. `DictBuffer` and `HeapBuffer` behind one contract (already released, duplicate, conflict, capacity that always admits the next entry, checkpoint start), with heap invariants, complexity, priority queue versus scheduler, and dict versus heap. `GapAwareBuffer` with an injected monotonic clock, recovery through a fetch hook, and explicit recorded skips. Received, released, applied and checkpointed, with a crash and restart from a file-backed checkpoint.
- **Yesterday's Orders.** The three conditions under which a cache is safe, with a TTL cache on an injected clock. A frozen dataclass with tuples versus a mutable cached dict. Current-version lookup separated from version-keyed caching. LRU eviction and `cache_info`. Per-process scope. `lru_cache` on an async def (the cached coroutine raises on a second await) versus a single-flight loader that caches no failures. Autouse fixtures that clear caches, with a mutation check showing the test depends on its fixture.
- **A Badge Without a Bloodline, section 5.** A synchronous `EventStore` with a written payload, duplicate and ownership contract. `InMemoryStore` with deep copies. `SqliteStore` with whole-payload JSON, caller-owned connection, one transaction per append, and only uniqueness `IntegrityError` translated. Parametrized contract tests, three drifted fakes as negative controls (overwriting, status-only, sharing), and SQLite-specific tests kept separate.

### 4. Simulation and quiz changes

- `sim-out-of-order-01` keeps its five step IDs (v3, v1-v2, crash, poison, concurrent). The text now records stale IDs, restarts the consumer, notes uncertain commits and failed quarantines, and gives each thread its own connection.
- `quiz-out-of-order-01` keeps guard, atomic, crash and poison, and stays at 6 questions with a pass mark of 80. `heap` and `cache` moved to the new quizzes; `equal` and `stale-recorded` replace them.
- New: `sim-missing-dispatch` (5 steps) and `quiz-missing-dispatch` (6 questions, including the moved `heap`); `sim-yesterdays-orders` (5 steps) and `quiz-yesterdays-orders` (6, including the moved `cache`).
- `quiz-badge-without-bloodline` gains `fake-contract` (multiple choice) and goes from 5 to 6 questions.
- New diagrams with full text descriptions: `reorder-buffer` (Missing Dispatch section 2) and `shared-cached-value` (Yesterday's Orders section 2). `version-guard` was re-reviewed against v2.

### 5. Challenge and runner compatibility

- `challenge-out-of-order`: the starter, tests, points, visibility and reference are unchanged. New `tests/test_out_of_order_controls.py`:
  - nine flawed variants, one edit each from the reference, each rejected by the test that targets it: no version guard, equal version applied, stale not recorded, autocommit statements, deferred transaction, changes logged for stale events, quarantine keeps the reason instead of the body, string versions coerced, poison not deduplicated;
  - the reference run on a temporary database file from four threads with independent connections, over 12 seeds, against a model sharing no code with it. It checks state, processed and dead-letter IDs, duplicate, quarantine and applied counts, and that the changes log never goes backwards.
- **Known grader gap**, kept by the "grading unchanged" decision and confirmed by the owner: a solution that writes IDs to `processed` but checks duplicates against an in-memory set is accepted, because no test redelivers through a new `Projection`. It is recorded as a strict xfail, so tightening the grading will flip it. A one-line fix is available if the owner wants it: redeliver through `projection(path)` in `test_out_of_order_duplicate_delivery`. Correct solutions would be unaffected.
- `challenge-missing-dispatch`: `SequenceBuffer`, 9 tests (5 public, 4 hidden), 100 points. Ten flawed variants were each rejected during development: late copies stored, conflict overwrites, capacity refuses the next entry, a full buffer stores anyway, gap clock restarts, strict timeout, recover skips, skip accepts any number, bool accepted, checkpoint off by one.
- `challenge-yesterdays-orders`: `freeze_policy`, `PolicyCache`, `AsyncPolicyLoader`, 9 tests (4 public, 5 hidden), 100 points. Ten flawed variants were each rejected: regions left as a list, bool accepted, regions unchecked, inclusive TTL, version never re-asked, cache by name, FIFO eviction, invalidate clears policies, no single flight, failures cached.
- `contract/challenges.json` was regenerated.

### 6. Tests executed and results

- Runner: 414 passed, 57 skipped (sandbox images not built locally), 1 xfailed (the gap above). Ruff check and format are clean.
- Vitest: 3,230 of 3,230 passed after the approved regenerations and budget changes.
- `tsc -b` and eslint are clean.
- Playwright (2 workers): `atlas-journey` and `diagrams` specs, 282 passed (264 skipped by project rules), including both new diagrams at every width and theme.
- Visual baselines: Docker is down locally; CI's visual job will report the changed pages.

### 7. Revised instructional durations

Badge 25 → 35 minutes, Missing Dispatch 35, Yesterday's Orders 30, out-of-order 40 → 35. The material that was one 40-minute lesson is now 110 minutes across four lessons.

### 8. Registry and progress compatibility

- Out-of-order keeps `lesson-out-of-order-01`, `sim-out-of-order-01`, `quiz-out-of-order-01`, `challenge-out-of-order` and all six test IDs. Its lesson version is now 2.
- Badge keeps its IDs and is now version 2.
- Saved answers for out-of-order's `heap` and `cache` questions no longer match a question there. Passport evidence for them is renamed in the curated assessed lists to the new quizzes' keys.
- Concept map and competency evidence were re-derived. C-SB-03, C-XT-02, C-FG-02 and C-FG-03 now introduce through the new lessons.
- Bounties: catalog version 12, with out-of-order requiring `missing-dispatch` instead of issue 333's lesson. The golden 30-day schedule was regenerated with the owner's approval; the first-code guarantee now picks a challenge on day 1.
- Budgets (ADR 0004 §8, raised with the owner's approval): progress from 950 KB to 1,000 KB (a worst-case year measured 990,323 bytes, 967.1 KB), and rows from 5,000 to 5,300 (a heavy year's first sync measured 5,127).
- The registry baseline was regenerated with the owner's approval.
- Atlas: `missing-dispatch` is in Signal Basin and `yesterdays-orders` in The Forge, 74 destinations. Cartography was regenerated.
- Art is pending: both entries are `pending-original-art`, and both requests were added to issue 407 (Batch A, Forge, and Batch C, Signal Basin).
- Reference guide: new `reorder-buffer` and `frozen-cache` entries. The `protocol` entry is now synchronous and links Badge.

### 9. Remaining limitations

- The in-memory dedupe grader gap (section 5).
- The new lessons are not on an Atlas route.
- Out-of-order still has no interactive lab.
- The badge quiz's new question is assessed only for C-FG-03.
