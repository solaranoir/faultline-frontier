# Issue 322: Accepting Work Isn't Finishing It, decomposed

Brief: `refactors/backpressure-and-failures.md`. Branch `phase_8/322-backpressure-and-failures`, stacked on issue 325's branch (PR #402), because the new lessons go after Last Dispatch on the trail.

## Decisions (confirmed by the owner)

These were taken overnight by analogy with issues 287 and 325, while the owner was unavailable. The owner has since confirmed them.

1. **Positions.** The four new lessons go at trail positions 19–22, and the lab keeps the `backpressure-and-failures` slug at 23. `READY_LESSON_COUNT` goes from 18 to 23.
2. **Required labs for the new lessons.** Each new lesson has a required graded challenge, as in issues 287 and 325. #297 (trail-wide Proving Grounds policy) is still open.
3. **The lab's challenge is optional.** The original module had no challenge, so the new `challenge-signal-pipeline` is optional and its completion rule doesn't change. No warm-up retires.

## Original inventory

- **Lesson** `lesson-backpressure-and-failures-01`, 55 minutes, six sections:
  1. circuit breakers (implementation, fake-clock test, half-open warning citing "Edition 15");
  2. backpressure (producer-blocking test);
  3. "cancellation does not cross the network" (Event-synchronised fake-db test);
  4. ExceptionGroup (TaskGroup example);
  5. async iterators (midway-failure test);
  6. asyncio.Queue.

  It ended with a 10-minute lab (20 observations, queue of 5, two workers), a breaker bonus, an interview question and the principle.
- **Simulation** `sim-backpressure-and-failures-01`, "The Spot Flood", 5 steps: unbounded-queue, bounded-queue, breaker-opens, half-open, cancel-not-rollback.
- **Quiz** `quiz-backpressure-and-failures-01`, 80%, 7 questions: half-open, fake-clock, unbounded-queue, cancellation-rollback, except-star, task-done, mechanisms.
- **Challenge:** none.

## Problems found

- **The breaker section duplicated Circuit Breaker Recovery.** That lesson was expanded in #288. Its half-open warning promised limited probes, but its implementation admits any number of callers.
- **The producer-blocking test never observed blocking.** It recorded `qsize()` after each put, and the consumer only called `sleep(0)`. It would pass with a queue that never filled.
- **"Cancellation does not cross the network" is too absolute.** A closed connection often does reach the server. The accurate claim is that cancellation does not guarantee rollback. The fake-db fixture was referenced but never defined.
- **The ExceptionGroup example presented a scheduling accident as a guarantee.** Both failures arrive only because of the ready-queue order. One extra `await` and TaskGroup cancels the second task first (verified).
- **`asyncio.sleep(0)` was unexplained.** The examples used it with no account of what it does.
- **The lab's capacity check could not detect an unbounded queue.**

## New inventory

| Pos | Slug | Title | Min | Simulation (steps) | Quiz (Qs, pass) | Challenge |
|---|---|---|---|---|---|---|
| 19 | `backpressure-and-queues` | The Bottleneck Trail: Backpressure and Bounded Queues | 35 | `sim-backpressure-and-queues` The Spot Flood (5) | `quiz-backpressure-and-queues` (6, 75%) | `challenge-backpressure-and-queues` (6 tests) |
| 20 | `cancellation-and-rollback` | No Taking It Back: Cancellation, Commit, and Rollback | 30 | `sim-cancellation-and-rollback` The Client Hung Up (5) | `quiz-cancellation-and-rollback` (6, 75%) | `challenge-cancellation-and-rollback` (6) |
| 21 | `exception-groups` | When the Posse Falls Apart: ExceptionGroup and except* | 30 | `sim-exception-groups` Forty Records, Nine Problems (5) | `quiz-exception-groups` (6, 75%) | `challenge-exception-groups` (6) |
| 22 | `async-iterators` | Signals on the Wind: Async Iterators and Streaming | 30 | `sim-async-iterators` The Night the Link Dropped (5) | `quiz-async-iterators` (6, 75%) | `challenge-async-iterators` (6) |
| 23 | `backpressure-and-failures` | Accepting Work Isn't Finishing It: The Signal Processing Pipeline | 45 | `sim-backpressure-and-failures-01` Twenty Signals, Two Workers (5) | `quiz-backpressure-and-failures-01` (6, 80%) | `challenge-signal-pipeline` (6, optional) |

Total: 170 minutes, replacing one 55-minute module.

## Migration map

| Original | Goes to |
|---|---|
| §1 breaker class, fake clock, recovery test, half-open warning | Not moved: Circuit Breaker Recovery already teaches all of it (see below). The lab's optional-extension callout points there and to The Half-Open Stampede. |
| §2 backpressure + §6 asyncio.Queue | The Bottleneck Trail, merged. The 1,000/s vs 600/s scenario is kept, and the blocking test is rewritten. |
| §3 cancellation | No Taking It Back. Its Event-synchronised test is kept, with a complete fake fixture. |
| §4 ExceptionGroup | When the Posse Falls Apart, taught without asyncio. The TaskGroup example is kept, with its scheduling corrected. |
| §5 async iterators | Signals on the Wind. The midway-failure test is kept verbatim. |
| 10-minute lab, interview question, principle | The lab module: 20 observations, queue of 5, two workers, the sorted-id invariant. The interview question and principle are kept verbatim. |
| Simulation steps unbounded-queue, bounded-queue | The Spot Flood in The Bottleneck Trail, same step ids |
| Step cancel-not-rollback | The Client Hung Up, same step id |
| Steps breaker-opens, half-open | Retired (Circuit Breaker Recovery's simulation covers them) |
| Quiz unbounded-queue, task-done | The Bottleneck Trail, same ids |
| Quiz cancellation-rollback | No Taking It Back, same id |
| Quiz except-star | When the Posse Falls Apart, same id |
| Quiz half-open, fake-clock, mechanisms | Stay in the lab quiz. half-open is reworded for workers that share a breaker. |

## Circuit-breaker consolidation

Circuit Breaker Recovery (#288) already teaches:

- deterministic clock injection (`RecoveringBreaker(clock=...)`, `FakeClock`);
- cooldown boundaries (tests at t = 29.9 and t = 30.0);
- failed recovery probes, and the cooldown restarting from the failed probe;
- consecutive-failure accounting (a success resets the count);
- failure classification.

Its `RecoveringBreaker` docstring already says it is one-caller-at-a-time. Atomic probe admission is deliberately left to The Half-Open Stampede (#294), whose challenge asks the learner to build it.

So nothing needed to move, and Circuit Breaker Recovery is unchanged; editing it here would collide with #294. The duplicated material is gone from this module:

- **The half-open mismatch:** removed with the section.
- **"Edition 15":** replaced by a stable lesson reference.
- **The lab's optional breaker extension:** now says the sequential breaker is not safe for two workers, and points to The Half-Open Stampede.
- **Breaker challenge contracts:** untouched.

## Implementation report

### New and modified files

- **New, for each of the four slugs:** a lesson, simulation, quiz and challenge under `src/content/{lessons,simulations,quizzes,challenges}/`.
- **New runner files, for each of the five labs:** `starter_*.py`, `tests_*.py` and `tests/reference_solutions/*.py`, registered in `challenges/__init__.py`.
- **Rewritten (same ids):** `src/content/{lessons,simulations,quizzes}/backpressure-and-failures.ts`.
- **Wiring:**
  - `registry.ts`, `release.ts` (23), the asset manifest (four `pending-original-art` entries), `placements.json`, and four territory SVGs;
  - `concept-map.ts`, the `editorial-edges.ts` cancellation contrast (now evidenced by `cancellation-and-rollback`), `reference.ts` lesson links;
  - `bounties.ts` (catalog version 8), `competencies.ts` (derived), `contract/challenges.json`;
  - the tests that pin any of these.

### Technical corrections

- **Backpressure test:** fills the queue, starts `put()` in a task, and asserts it is not done until an item is taken. The lab's capacity test counts how many observations the source has yielded while both workers are held, which must be exactly 2 + 5 + 1.
- **Cancellation:** "cancellation does not guarantee rollback" replaces "does not cross the network". The lesson adds:
  - the five states of a remote operation, and what an ambiguous outcome is;
  - that CancelledError is a BaseException (demonstrated);
  - rollback before commit and never after it;
  - idempotent retries;
  - the limits of fakes versus integration tests.
- **ExceptionGroup:** taught synchronously first. The lesson covers:
  - `except*` semantics and the rules for using it;
  - leaf accounting, `split()` and `subgroup()`;
  - expected versus unexpected failures;
  - an executable demonstration that TaskGroup's collected failures depend on scheduling.
- **Async iterators:** the lesson adds:
  - coroutine, generator and async generator compared;
  - a pull-based trace;
  - what `sleep(0)` does;
  - that `break` doesn't close an async generator, and `aclosing()` does (demonstrated);
  - checkpoint and duplicate handling on reconnect.
- **Lab:** the lesson defines the observation states and the runtime invariants with their assumptions. It writes down policies for:
  - processing errors and unexpected failures;
  - source interruption (finish what was accepted, then re-raise);
  - cancellation and shutdown;
  - completion order versus arrival order.

### Diagrams and worked examples

- **Diagrams:** a queue-growth table and bar, and producer/consumer and pipeline diagrams, as illustrative blocks.
- **Executable examples:** every one was run and its printed output checked against the comments: 15 scripts and 6 test examples.
- **Explanations that claim a test fails against a broken variant** were checked against that variant. One claim was false and was fixed by having the fake count rollbacks.

### Labs

Each reference passes. Each lab rejects flawed versions; 29 were tried in all, including:

- not calling task_done on failure;
- no worker cleanup;
- catching BaseException;
- `except Exception` around rollback;
- commit inside the rollback try;
- missing idempotency;
- shallow leaf walk, stopping at the first error, plain `except`;
- no `finally` in the generator, `take()` without `aclosing()`;
- no de-duplication, restarting from 0, unlimited reconnects;
- an unbounded queue, no drain on source failure, a fixed worker count.

Waits are bounded, so a flawed version fails instead of stalling the run. Two tests needed extra handling for workers that swallow cancellation. Two checks had to move before `asyncio.run()` returns, because its shutdown closes abandoned generators.

### Prerequisites and navigation

| Lesson | Prerequisites |
|---|---|
| The Bottleneck Trail | Hold Your Horses |
| No Taking It Back | Duplicate Writes and Racing the Deadline |
| When the Posse Falls Apart | TaskGroup |
| Signals on the Wind | The Bottleneck Trail: its pull-based pacing builds on backpressure. This also keeps its Greenhorn bounty out of the set open to brand-new learners, which the Bounty Board's two-week rotation caps at 14. |
| The lab | The four new lessons |

Previous/next navigation follows registry order. Each lesson's debrief names the next one.

### Progress compatibility

- **Saved progress:** keyed by slug. The lab keeps its slug, lesson id, simulation id and quiz id.
- **Lab completion:** its challenge is optional, so its completion percentage is unchanged.
- **Quiz passes:** earlier passes stay passed.
- **Credentials:** passport definitions are drafts. The moved quiz items now point at their new lessons, and the derived lists were recomputed. The Demonstrated-unavailable list is unchanged.

### Remaining limitations

- **Art:** the four new lessons use `pending-original-art` placeholders. Their prompts were added to art ticket #401.
- **Bounty prerequisites:** the lab challenge's bounty requires three of the four prerequisite lessons, because the catalog allows at most four.
- **Python 3.13's `Queue.shutdown()`** is mentioned, not required.

### Budgets

A worst-case year's progress measured 730,097 bytes (713.0 KB) against the 650 KB budget, and its first sync was 3,817 rows against 3,500. With owner approval, the limits were raised to 750 KB and 4,000 rows (ADR 0004 §8).
