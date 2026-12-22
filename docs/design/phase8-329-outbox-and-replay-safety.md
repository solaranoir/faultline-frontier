# Issue 329: Atomicity Has Boundaries, decomposed

Brief: `refactors/outbox-and-replay-safety.md`. Branch `phase_8/329-outbox-and-replay-safety`, stacked on issue 322's branch (PR #406 lands issues 322 and 338 on main), because the new lessons go after the Observation Correction Service on the trail.

## Decisions (confirmed by the owner)

1. **Positions.** The six new lessons go at trail positions 30–35. The lab keeps the `outbox-and-replay-safety` slug at 36. `READY_LESSON_COUNT` goes from 29 to 36.
2. **Required labs for the new lessons.** Each new lesson has a required graded challenge, as in issues 287, 325, 322 and 338.
3. **The lab's challenge is optional.** The original module had no challenge, so `challenge-observation-relay` is optional, and the module's completion rule doesn't change.
4. **Graded code is standard-library only.** It uses sqlite3, pytest and an in-process fake broker. No runner or dependency changes.

Mission art for the six lessons is tracked in issue #407, with issue 338's five.

## Original inventory

- **Lesson** `lesson-outbox-and-replay-safety-01`, 55 minutes, six sections:
  1. database isolation levels, with the $80/$100 race;
  2. the transactional outbox;
  3. duplicate events and replay safety;
  4. `functools.singledispatch`;
  5. descriptors;
  6. advanced pytest fixtures.

  It ended with a 10-minute lab (a mini outbox for radio observations), an interview question and the principle.
- **Simulation** `sim-outbox-and-replay-safety-01`, "The Event That Never Left", 5 steps: dual-write, outbox-write, publisher-retry, crash-after-send, idempotent-consumer.
- **Quiz** `quiz-outbox-and-replay-safety-01`, 80%, 7 questions: anomaly, invariant, outbox-what, delivery, replay, dispatch, fixture-scope.
- **Challenge:** none.

## Problems found

- **Isolation was presented as the fix for a write race.** The $80/$100 race is a lost update from read-then-write code. Changing the isolation level only helps on databases and levels that detect it, and then only with a retry. The race needs a conditional write. Read anomalies, such as a report mixing two moments, were not shown at all.
- **The invariant could not be measured.** The example kept only a balance, and a lost update leaves a plausible balance. The new lesson records payouts, so paid out plus balance equals deposits can be checked.
- **SQLite and Python's sqlite3 transaction behavior was left implicit.** In its default mode, the module begins a transaction only before DML, so two SELECTs are two snapshots unless the code says BEGIN. WAL mode gives an explicit read transaction one snapshot.
- **The outbox's guarantee was stated without its assumptions.** "Every committed event is eventually published" holds only while a publisher runs and is monitored, the broker acknowledges only what it stored, and rows aren't deleted before they are published. Publishing order, event ids chosen once and stored, and the risk of two uncoordinated publishers were missing.
- **Replay safety stopped at event ids.** A replay under a new event id (a backfill, a republish) was counted again. Business identity and a written policy for new events about finished work were missing. So was acknowledgement timing.
- **A broad `except IntegrityError` was the natural reading of "insert a marker".** It turns every constraint failure into a "duplicate" that is acknowledged and lost. The new lesson uses `ON CONFLICT DO NOTHING` and the row count.
- **singledispatch's bool trap was not mentioned.** bool is a subclass of int, so `True` takes int's route unless bool is registered.
- **Descriptors were described without lookup precedence.** Data versus non-data descriptors, per-instance storage, and the shared-slot mistake were missing.
- **"pytest runs the teardown even when the test fails" was too strong.** Teardown after `yield` runs only if setup reached the `yield`. A setup that fails halfway leaks what it had opened unless the cleanup was registered first (`ExitStack`, `request.addfinalizer`).
- **The lab was 10 minutes and only covered the producer.** It now covers both transaction boundaries, the gap between them, deterministic failure injection, and an independent business total.

## New inventory

| Pos | Slug | Title | Min | Simulation (steps) | Quiz (Qs, pass) | Challenge |
|---|---|---|---|---|---|---|
| 30 | `isolation-and-invariants` | Atomicity Has Boundaries: Database Isolation and Business Invariants | 35 | `sim-isolation-and-invariants` One Strongbox, Two Clerks (5) | `quiz-isolation-and-invariants` (6, 75%) | `challenge-isolation-and-invariants` (7 tests) |
| 31 | `transactional-outbox` | The Dispatch That Never Left: Transactional Outboxes | 35 | `sim-transactional-outbox` The Event That Never Left (5) | `quiz-transactional-outbox` (6, 75%) | `challenge-transactional-outbox` (7) |
| 32 | `replay-safe-consumers` | The Echo That Arrived Twice: Replay-Safe Consumers | 35 | `sim-replay-safe-consumers` Echoes at the Weather Desk (5) | `quiz-replay-safe-consumers` (6, 75%) | `challenge-replay-safe-consumers` (6) |
| 33 | `single-dispatch` | Different Signals, Different Routes: Runtime Type Dispatch with singledispatch | 25 | `sim-single-dispatch` The Sorting Chute (5) | `quiz-single-dispatch` (6, 75%) | `challenge-single-dispatch` (7) |
| 34 | `descriptors` | The Gatekeeper: Reusable Attribute Validation with Python Descriptors | 30 | `sim-descriptors` The Gate Every Value Passes (5) | `quiz-descriptors` (6, 75%) | `challenge-descriptors` (8) |
| 35 | `pytest-fixtures` | Leave No Trace: pytest Fixtures and Resource Lifecycle | 30 | `sim-pytest-fixtures` The Suite That Fails One Run in Three (5) | `quiz-pytest-fixtures` (6, 75%) | `challenge-pytest-fixtures` (8) |
| 36 | `outbox-and-replay-safety` | Both Sides of the Boundary: The Radio Observation Relay | 45 | `sim-outbox-and-replay-safety-01` The Relay Under Fire (5) | `quiz-outbox-and-replay-safety-01` (6, 80%) | `challenge-observation-relay` (9, optional) |

Total: 235 minutes, replacing one 55-minute module. One title differs from the brief, with the owner's approval: lesson 35 drops "Advanced" (the brief has "Leave No Trace: Advanced pytest Fixtures and Resource Lifecycle"), because with the web font loaded the longer title wraps to a third line on the 1440 px trail and fails the font-swap layout test. The first lesson keeps the original title's opening, "Atomicity Has Boundaries", because the isolation material is where that principle starts.

## Migration map

| Original | Goes to |
|---|---|
| §1 isolation levels, the $80/$100 race, the anomaly definitions | Atomicity Has Boundaries (30). The race is kept and now records payouts, so the invariant can be measured. Read anomalies get their own example (a report), and the fix is a conditional UPDATE. |
| §1 callout: guarantees differ by database; assert the invariant | Lesson 30, section 3 (what each level promises, and where) and section 6 (testing the invariant). |
| §2 the outbox, at-least-once callout | The Dispatch That Never Left (31), expanded with the publisher, the crash between send and mark, assumptions, one publisher, and tests without a broker. |
| §3 replay safety, "deliver every event twice" | The Echo That Arrived Twice (32), expanded with business identity, targeted duplicate detection, acknowledgement timing and retention. |
| §4 singledispatch | Different Signals, Different Routes (33). |
| §5 descriptors | The Gatekeeper (34). |
| §6 fixtures, scope callout | Leave No Trace (35), with the teardown claim corrected. |
| 10-minute lab, interview question, principle | The lab module, expanded to 45 minutes. The same radio observations and ObservationReceived event. The interview question and principle are kept verbatim. Lesson 31 has its own interview question, so the two don't repeat each other. |
| Simulation steps dual-write, outbox-write, publisher-retry, crash-after-send | `sim-transactional-outbox`, same step ids and the title "The Event That Never Left", plus a new mark-first step. |
| Step idempotent-consumer | `sim-replay-safe-consumers`, same step id. |
| Quiz anomaly, invariant | Lesson 30, same ids. |
| Quiz outbox-what, delivery | Lesson 31, same ids. |
| Quiz replay | Lesson 32, same id. |
| Quiz dispatch | Lesson 33, same id. |
| Quiz fixture-scope | Lesson 35, same id. |
| Diagram `outbox-boundary` (customer service and billing) | The lab, redrawn for the relay (producer handler, outbox, relay, broker, weather desk consumer). |
| The lab's comparison (the race, then one atomic statement) | Retired; the same code is now in lesson 30's sections 4 and 5. |

The lab keeps `sim-outbox-and-replay-safety-01` and `quiz-outbox-and-replay-safety-01`, so saved completions still resolve. Their content is new: the simulation runs the relay end to end while each part fails once, and the quiz has six questions on the relay as a whole.

## Implementation report

### 1. New and modified lesson identifiers

- **New:** `lesson-isolation-and-invariants`, `lesson-transactional-outbox`, `lesson-replay-safe-consumers`, `lesson-single-dispatch`, `lesson-descriptors` and `lesson-pytest-fixtures`, each with `sim-<slug>`, `quiz-<slug>` and `challenge-<slug>`.
- **Modified (same ids, version 2):** `lesson-outbox-and-replay-safety-01`, `sim-outbox-and-replay-safety-01` and `quiz-outbox-and-replay-safety-01`. New: `challenge-observation-relay` (optional).

### 2. Files

- **New, for each of the six slugs:** a lesson, simulation, quiz and challenge under `src/content/{lessons,simulations,quizzes,challenges}/`.
- **New runner files, for each of the seven challenges:** `starter_*.py`, `tests_*.py` and `tests/reference_solutions/*.py`, registered in `challenges/__init__.py`. `contract/challenges.json` regenerated.
- **Rewritten (same ids):** `src/content/{lessons,simulations,quizzes}/outbox-and-replay-safety.ts`, and a new `src/content/challenges/observation-relay.ts`.
- **Diagrams:**
  - added: `report-snapshot` and `lost-update-ledger` (timelines, lesson 30); `dual-write` (sequence) and `outbox-crash` (timeline, lesson 31); `ack-timing` (sequence, lesson 32); `attribute-lookup` (schematic, lesson 34); `fixture-lifecycle` (sequence, lesson 35);
  - `outbox-boundary` redrawn for the lab;
  - all placed in `presentation.ts`.
- **Wiring:**
  - `registry.ts`, `release.ts` (36), the asset manifest (six `pending-original-art` entries, matching #407), `placements.json`, and four territory SVGs;
  - `concept-map.ts`, the two `editorial-edges.ts` links the old module evidenced (now `transactional-outbox` and `replay-safe-consumers`), and `reference.ts` lesson links;
  - `bounties.ts` (catalog version 10, golden schedule regenerated), `competencies.ts` (derived);
  - The Land Office Rush's recommended lessons (here and in the expedition catalog) now name the outbox lesson;
  - prerequisites and mentions in later lessons (below);
  - the tests that pin any of these, and the e2e Atlas count (70 destinations).
- **Retired:** nothing. The Integrity Trail route and `seal-integrity-trail` still list `outbox-and-replay-safety`. The lab keeps that slug and still teaches the outbox and replay safety, so the route is unchanged.

### 3. Redistribution map

See the migration map above.

### 4. Technical corrections

- **Isolation:**
  - write anomalies are separated from read anomalies;
  - the lost update is reproduced on two connections and measured with recorded payouts;
  - the fix is a conditional UPDATE whose row count decides;
  - isolation levels across PostgreSQL, MySQL InnoDB and SQLite, including what PostgreSQL's REPEATABLE READ does to read-then-write code (SQLSTATE 40001, retry) and what MySQL's doesn't;
  - Python's sqlite3 implicit transactions;
  - one read transaction for a consistent report;
  - bool rejected as an amount;
  - concurrency tests that force the bad interleaving instead of hoping for it.
- **Outbox:**
  - the dual write in both orders;
  - the event id chosen once, at write time;
  - the publisher stops at the first failure, so later events don't overtake earlier ones;
  - send then mark (duplicates) versus mark then send (loss);
  - the guarantee's assumptions;
  - one publisher, leases, `FOR UPDATE SKIP LOCKED`, and CDC introduced conceptually;
  - deterministic tests with a fake broker and injected failures.
- **Consumers:**
  - event identity versus business identity, each with its own unique key;
  - `ON CONFLICT DO NOTHING` with the row count, instead of a broad `IntegrityError`;
  - an explicit policy (applied, duplicate, already_counted);
  - acknowledgement only after commit;
  - marker retention;
  - effects outside the database.
- **singledispatch:**
  - resolution by MRO;
  - the bool trap;
  - registration forms;
  - the dispatch argument must be positional;
  - `dispatch()` and `registry` for tests;
  - a fallback that fails loudly;
  - `Decimal("1.005")` rounding explained.
- **Descriptors:**
  - the attribute lookup order;
  - data versus non-data descriptors;
  - `__set_name__`;
  - per-instance storage;
  - validate before storing;
  - when a property, a dataclass's `__post_init__` or a library is the better tool.
- **Fixtures:**
  - the lifecycle;
  - what "always" means (setup that fails before `yield`, killed processes);
  - `ExitStack`;
  - scope;
  - order-dependent failures from shared state, and restoring state in place;
  - `tmp_path` versus `tmp_path_factory`;
  - `monkeypatch`;
  - autouse used sparingly.

### 5. Simulations, quizzes and labs

- **Simulations:** each new lesson has a five-step simulation whose steps follow the lesson's incident and repair. The lab's runs the relay through a refused send, a crash after the broker accepted an event, and a consumer failure, then checks the business total.
- **Quizzes:** six questions each, 75% for lessons, 80% for the lab. They mix single-choice, multiple-choice and true/false questions. Seven original questions moved with their ids, and every question is mapped to concepts in `concept-map.ts`.
- **Challenges:** each reference solution passes and each starter fails. Each challenge rejects flawed versions, 63 in all, each failing at least one test:

| Challenge | Flawed versions tried |
|---|---|
| Isolation and invariants | 10 |
| Transactional outbox | 9 |
| Replay-safe consumers | 7 |
| singledispatch | 10 |
| Descriptors | 10 |
| pytest fixtures | 7 |
| The lab | 10 |

- **Deterministic interleavings.** The isolation and consumer challenges make interleavings deterministic with a connection whose `execute` (on the connection and on its cursors) pauses at chosen statements. A read-then-write version fails every time: 15 of 15 and 10 of 10 repeated runs. Python's `Connection.execute` doesn't go through an overridden `cursor()`, so the interception overrides both.
- **Failure injection.** The outbox and lab challenges inject broker refusals, crashes after the broker accepted a message, and failing statements at known points. The lab's seeded schedule uses `random.Random(329)`.
- **Harness constraint.** The runner reports one result per test id, so the challenge tests loop over cases instead of using `pytest.mark.parametrize`.
- **Verified examples.** Every executable example in the seven modules was run in its own scratch directory, and its output was checked against the text.

### 6. Progress compatibility

- **Saved progress:** keyed by slug. The lab keeps its slug, lesson id, simulation id and quiz id.
- **Lab completion:** its challenge is optional, so its completion percentage is unchanged.
- **Quiz passes:** earlier passes stay passed.
- **Credentials:** passport definitions are drafts. The moved quiz items now point at their new lessons, and the derived lists (Introduced, Applied, Demonstrated) were recomputed, as in issues 322 and 338. Only C-XT-05 is still unavailable at Demonstrated.

### Prerequisites and navigation

| Lesson | Prerequisites |
|---|---|
| Atomicity Has Boundaries | Two Clerks, One Ledger; No Taking It Back |
| The Dispatch That Never Left | Atomicity Has Boundaries; Correct at the Boundary |
| The Echo That Arrived Twice | The Dispatch That Never Left; The Shipment That Arrived Twice |
| Different Signals, Different Routes | The Echo That Arrived Twice |
| The Gatekeeper | Different Signals, Different Routes; Carved in Stone |
| Leave No Trace | The Gatekeeper |
| The lab | Lessons 30, 31, 32 and 35 |

Five later lessons named the old title as a prerequisite. Each now names the lesson that holds what it builds on:

- Recovery Is the Normal Path, What Happened vs What Is Known and The Phantom Commit: The Dispatch That Never Left;
- A Controlled Outcome for Every Message and The Out-of-Order Outpost: The Echo That Arrived Twice.

The Two-Version Frontier uses singledispatch, so it now also lists Different Signals, Different Routes. Text mentions in The Two-Version Frontier, The Success Nobody Heard About, Duplicate Writes, The Expiring Claim, The Shipment That Arrived Twice, A Controlled Outcome for Every Message, What Happened vs What Is Known and The Phantom Commit now name the specific new lesson. The matching bounty requirements moved with them.

Previous/next navigation follows registry order. Each lesson's debrief names the next one.

### 7. Test results

- **Runner:** `pytest`, 441 passed. `ruff check` and `ruff format --check` are clean. `contract/challenges.json` was regenerated.
- **Application:** `tsc` and `eslint` are clean. vitest: 124 files, 3,113 tests passed.
- **End to end:** Playwright (desktop, mobile and the Midnight Watch accessibility projects) 2,383 passed and 385 skipped. This covers desktop and mobile layouts, reflow at 320 px, and axe checks.
- **Visual** (pinned Docker image, as in CI): 256 passed after the one approved baseline.
- **Production build:** `npm run build` succeeds; Playwright serves it.

### Budgets and baselines (owner-approved)

- **Progress** (ADR 0004 §8): a worst-case year measured 924,414 bytes (902.7 KB) against 900 KB. Raised to 950 KB.
- **Sync** (ADR 0004 §8): a heavy year's first sync was 4,799 rows against 4,600. Raised to 5,000.
- **Atlas payload:** still under 850 KB; unchanged.
- **Registry baseline:** regenerated, because the lab's quiz and challenge are new. Its ids are unchanged.
- **Screenshots:** only `home-midnight-1440.png` changed. That baseline dated from before the Atlas and Passport nav links, and had stayed just inside the 1% tolerance; the new lesson counts took it over.

Issue #405 (moving lesson content out of the main bundle) is the lasting fix for the growing budgets.

### 8. Remaining limitations and deferred work

- **Mission art:** issue #407. Until then the six lessons show their family fallback.
- **Live infrastructure:** PostgreSQL behavior (REPEATABLE READ's serialization errors, `SKIP LOCKED`) is explained but not executed, because the Proving Grounds sandbox has only SQLite. Real brokers, CDC and OpenTelemetry-style tooling stay conceptual, as the brief allows.
- **Lab stretch goals** (two publishers with leases, retention pruning) are described, not graded.

### 9. Final durations

35, 35, 35, 25, 30, 30 and 45 minutes: 235 in all.
