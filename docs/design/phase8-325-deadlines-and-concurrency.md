# Issue 325: decomposing "Out of Time: Deadlines, Consistency, and Concurrency Limits"

Brief: `refactors/deadlines-and-concurrency.md`. Lesson: `deadlines-and-concurrency` (Daily Engineering Brief, Edition 2), trail position 14 before this change.

## Owner decisions (2026-12-20)

1. **Placement:** the four new lessons take positions 14–17, before the cumulative lab. The lab keeps the original slug at position 18. `READY_LESSON_COUNT` goes from 13 to 18.
2. **Proving Grounds:** each new lesson gets a required graded challenge, as in issue 287. Nobody's completion changes, because the lessons are new. The trail-wide policy is still open in #297.
3. **Warm-up:** the lab's Proving Grounds becomes the new "Last Dispatch" challenge, kept **optional**, so the lab's completion rule doesn't change. The Greenhorn warm-up `challenge-warmup-timeout` retires, as the backoff warm-up did in #287. That leaves one Greenhorn warm-up (The Phantom POST).

## The original lesson

| Activity | Id | Content |
|---|---|---|
| Lesson | `lesson-deadlines-and-concurrency-01` | 50 minutes, six numbered sections: timeouts vs deadlines; read-after-write; fault injection vs chaos; `asyncio.timeout`; `Semaphore`; `contextvars`. Then a 10-minute lab, an interview question and a principle |
| Simulation | `sim-deadlines-and-concurrency-01` | "The 2-Second Request", 5 steps: timeouts add up, deadline propagated, stale replica, semaphore, Redis fault injection |
| Quiz | `quiz-deadlines-and-concurrency-01` | 7 questions, 80% to pass |
| Challenge | `challenge-warmup-timeout` | Optional Greenhorn warm-up: fallback on timeout, 5 tests |
| Diagram | `deadline-budget` | A timeline of one 2,000 ms budget across three calls (presentation metadata) |

### Problems the brief names, confirmed in the content

- **Section 1** says that sending the remaining budget means "downstream work stops when nobody is waiting". Deadline metadata is advisory: the remote service must read it and enforce it. Cancellation is cooperative too, and it takes effect at the next `await`, not immediately.
- **Section 2's profile test** writes `"Wyatt"` without checking the write succeeded. It passes if the profile was already called Wyatt, and it polls even where the system promises read-your-writes.
- **Section 3** calls one Redis failure in an integration test "fault injection" and treats chaos engineering as the same thing at larger scale. It never states a hypothesis, a baseline or recovery.
- **Section 5's test** relies on `await asyncio.sleep(0)` letting every task reach the semaphore. That's a scheduling assumption, not explicit synchronization. Permit release after failure and cancellation is never tested.
- **The lab** is a 10-minute sketch, and its testing is a "bonus".

## New lesson inventory

| # | Slug | Title | Category | Territory (art family) | Minutes | Challenge (required unless noted) |
|---|---|---|---|---|---|---|
| 14 | `request-deadlines` | Out of Time: Racing the Deadline | distributed-systems | Deadlock Canyon | 30 | `challenge-request-deadlines` |
| 15 | `concurrency-limits` | Hold Your Horses: Concurrency Limits | python | Forge | 30 | `challenge-concurrency-limits` |
| 16 | `read-after-write-consistency` | Word Travels Slow: Read-After-Write Consistency | distributed-systems | Phantom Flats | 30 | `challenge-read-after-write` |
| 17 | `fault-injection` | Controlled Demolition: Fault Injection | distributed-systems | Last Outpost | 30 | `challenge-fault-injection` |
| 18 | `deadlines-and-concurrency` | Last Dispatch: Building a Resilient Async Client | distributed-systems | Deadlock Canyon (unchanged) | 40 | `challenge-last-dispatch` (**optional**) |

Ids follow #287: `lesson-<slug>`, `sim-<slug>`, `quiz-<slug>`. The lab keeps every original id: `lesson-deadlines-and-concurrency-01`, `sim-deadlines-and-concurrency-01`, `quiz-deadlines-and-concurrency-01`.

Each Field Manual covers what the brief asks for:
- the mission and its engineering translation;
- numbered sections with worked examples, every executable one run;
- testing instruction;
- a sample lab problem that leads into The Proving Grounds;
- a debrief and a closing PRINCIPLE.

The existing page supplies the Failure Range, Knowledge Check, Proving Grounds and Mission Manifest.

## Migration map: where the original content goes

| Original | Goes to |
|---|---|
| Section 1, timeouts vs deadlines, and the `timeout_at` example | Request Deadlines sections 1–3, corrected. The `deadline-budget` diagram moves with it |
| Section 4, `asyncio.timeout` and `CancelledError` | Request Deadlines section 4 (cancellation semantics, corrected) |
| Section 5, `Semaphore` | Concurrency Limits, expanded. The test is rewritten with explicit synchronization |
| Section 2, read-after-write | Read-After-Write Consistency, expanded. The profile test is corrected |
| Section 3, fault injection vs chaos | Fault Injection, expanded and corrected |
| Section 6, `contextvars` | The lab, as a short refresher. ContextVars: Trace the Outlaws (lesson 6) teaches it in full |
| The 10-minute lab and its bonus tests | The lab's Field Manual and its graded `challenge-last-dispatch`. Testing becomes a required section |
| The interview question | The lab, extended with bulkheads, deadlines and concurrency limits |
| Simulation steps 1–2 ("The 2-Second Request") | Request Deadlines' simulation keeps the title and both steps, and adds three |
| Simulation steps 3, 4 and 5 | The read-after-write, concurrency-limits and fault-injection simulations, each expanded |
| `sim-deadlines-and-concurrency-01` | Rewritten for the lab: one dispatch run through every mechanism |
| Quiz: `timeouts-add-up`, `no-retry-after-deadline`, `cancelled-error` | Request Deadlines quiz |
| Quiz: `semaphore-not-rate-limiter` | Concurrency Limits quiz |
| Quiz: `bounded-polling` | Read-After-Write quiz, reworded to match the guarantee |
| Quiz: `fault-injection-first` | Fault Injection quiz, reworded to keep fault injection and chaos engineering distinct |
| Quiz: `contextvars-boundaries` | The lab's quiz |
| `challenge-warmup-timeout` | Retired (decision 3). Its fallback-on-timeout skill is graded again by the lab's per-dependency timeouts, and its "never swallow cancellation" test by every new lab |

## References to update

| File | Change |
|---|---|
| `src/content/registry.ts` | Four modules before the lab; the lab's challenge changes |
| `src/content/release.ts` and its test | `READY_LESSON_COUNT` 13 → 18 |
| `src/content/registry-baseline.json` | The lab's simulation, quiz and challenge change. **Needs the owner's approval** |
| `src/content/presentation.ts` | `deadline-budget` moves to `request-deadlines`. The diagram's `reviewedAgainst` notes are updated |
| `src/content/reference.ts` (Field Reference) | The semaphore, timeout-block and deadline-budget entries point at the new lessons |
| `src/content/atlas/routes.ts`, `editorial-edges.ts` | The concurrency route lists the new lessons; the deadline edge's evidence moves to `request-deadlines` |
| Asset manifest, placements, territory SVGs, Atlas counts | Four `pending-original-art` entries and four markers |
| `src/content/concept-map.ts` | Four new entries; the lab's entry is rewritten |
| `src/content/bounties.ts`, scheduler golden | New bounties; the warm-up bounty becomes a Deputy challenge; catalog version 6 → 7 |
| `src/passport/definitions/competencies.ts` | Rules recomputed from the concept map (all drafts) |
| `src/passport/definitions/seals.ts` | The Concurrent Frontier seal route keeps `deadlines-and-concurrency` (draft) |
| `src/content/brief-modules.test.ts` | Edition 2's step and question counts |
| Runner challenges, references, `contract/challenges.json` | Five challenges added; the timeout warm-up retired |

## Compatibility

- **Saved progress** is keyed by slug. The lab keeps its slug and ids, so completions stay. Its challenge stays optional, so its completion percentage doesn't change.
- **Quiz passes** stay passed. The new question ids only affect future attempts.
- **Warm-up attempts** stay in saved progress under the lab's slug.
- **Passport rules** are all drafts (decision 372, item 7), so no credential changes.
- **No new activity types, schemas, components or dependencies.**

## Implementation report

### New and modified files

- **New lessons (positions 14–17):** for each slug, a lesson, simulation, quiz and challenge under `src/content/{lessons,simulations,quizzes,challenges}/`. For each lab, a starter, grading tests and a reference solution under `services/runner`, registered in `challenges/__init__.py`.
- **Last Dispatch (position 18, slug and ids unchanged):** rewrites `lessons/`, `simulations/` and `quizzes/deadlines-and-concurrency.ts`, adds `challenges/last-dispatch.ts`, and adds its runner files.
- **Retired:** `challenge-warmup-timeout`, meaning its content file, runner starter and tests, reference solution and registration.
- **Wiring:**
  - `registry.ts`, `release.ts` (18), `presentation.ts` and `diagrams.ts` (the `deadline-budget` diagram moves to `request-deadlines`), `reference.ts`, the Atlas route rationale and editorial edge;
  - the asset manifest, placements, four territory SVGs, `concept-map.ts`, `bounties.ts` (catalog version 7), `competencies.ts`, and `contract/challenges.json`;
  - the tests that pin any of these.
- **The Atlas route keeps its membership:** the concurrency route still lists `deadlines-and-concurrency`, not the new lessons, because `atlas.test.ts` pins route membership to the design kit's `candidates.json`. Only its description changed.

### New lesson and activity identifiers

| Slug | Lesson | Simulation | Quiz | Challenge |
|---|---|---|---|---|
| `request-deadlines` | `lesson-request-deadlines` | `sim-request-deadlines` | `quiz-request-deadlines` (6 questions, 75%) | `challenge-request-deadlines` (7 tests) |
| `concurrency-limits` | `lesson-concurrency-limits` | `sim-concurrency-limits` | `quiz-concurrency-limits` (6, 75%) | `challenge-concurrency-limits` (6) |
| `read-after-write-consistency` | `lesson-read-after-write-consistency` | `sim-read-after-write-consistency` | `quiz-read-after-write-consistency` (6, 75%) | `challenge-read-after-write` (6) |
| `fault-injection` | `lesson-fault-injection` | `sim-fault-injection` | `quiz-fault-injection` (6, 75%) | `challenge-fault-injection` (6) |
| `deadlines-and-concurrency` | unchanged | unchanged id, rewritten (5 steps) | unchanged id, rewritten (6 questions, 80%) | `challenge-last-dispatch` (7, optional) |

Every simulation has 5 steps.

### Technical corrections

- **Deadline headers are advisory.** Sending a deadline doesn't stop downstream work; the receiver must enforce it. Send it as a duration, not an absolute time.
- **Cancellation is cooperative.** It takes effect at the next `await`. It doesn't stop a thread started with `to_thread`; an executable example shows the thread finishing after the timeout.
- **The profile test is corrected.** It now checks the write's and the read's responses, writes a unique value, and keeps one session for the write and the read. It asserts immediately for read-your-writes and polls only for eventual visibility.
- **Fault injection and chaos engineering are distinguished.** Chaos engineering is a hypothesis-driven experiment on a running system with a limited blast radius, not "fault injection at scale".
- **The semaphore test uses explicit synchronization.** Entered and release events replace the `sleep(0)` scheduling assumption. Permit release after failure, after cancellation, and when cancelled while queued is now tested.
- **The original 10-minute lab's timeout placement question** is answered in Hold Your Horses section 4 and built into Last Dispatch.

### Worked examples

Every executable code block was run: 9 scripts and 3 pytest examples. Illustrative blocks were parsed. The Last Dispatch test example was run against the reference solution.

### Assessment changes

- **Original quiz:** six of the seven questions moved, keeping their ids, to the lessons that teach them. `contextvars-boundaries` stays in the lab. `bounded-polling` and `fault-injection-first` were reworded to match the corrected content.
- **New questions:** 23 across the four lessons and the lab.
- **Labs:** each lab's reference solution passes its tests. Flawed versions fail them: per-call-only timeouts, negative budgets, retrying everything, leaked permits, per-call semaphores, always-primary and always-replica reads, a fixed sleep, a missing cache timeout, swallowed cancellation, `gather` instead of `TaskGroup`, and more. No flawed version can stall a run: every wait in the tests is bounded.

### Progress compatibility

- **Saved progress:** keyed by slug. Last Dispatch keeps its slug and every activity id, and its challenge is optional, so its completion percentage is unchanged.
- **Quiz passes:** earlier passes stay passed.
- **Warm-up attempts:** stay in saved progress.
- **Credentials:** passport definitions are all drafts, so none change. C-XT-03 can now reach Demonstrated, because the fault-injection lab adds a second practical activity.

### Revised durations

30 + 30 + 30 + 30 + 40 = 160 minutes, replacing the single 50-minute module.

### Remaining limitations

- **Art:** the four new lessons use `pending-original-art` placeholders. Follow-up: a ticket like #401.
- **Bounty prerequisites:** the lab's bounties require three of its four prerequisite lessons, because the catalog allows at most four.
- **Proving Grounds policy:** the trail-wide decision is still open in #297. These lessons follow the owner's decision for this issue.
