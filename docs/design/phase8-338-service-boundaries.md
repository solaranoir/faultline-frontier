# Issue 338: Correct at the Boundary, decomposed

Brief: `refactors/service-boundaries.md`. Branch `phase_8/338-service-boundaries`, stacked on issue 322's branch (PR #403), because the new lessons go after the Signal Processing Pipeline on the trail.

## Decisions (confirmed by the owner)

1. **Positions.** The five new lessons go at trail positions 24–28, and the lab keeps the `service-boundaries` slug at 29. `READY_LESSON_COUNT` goes from 23 to 29.
2. **Required labs for the new lessons.** Each new lesson has a required graded challenge, as in issues 287, 325 and 322.
3. **The lab's challenge is optional.** The original module had no challenge, so `challenge-observation-corrections` is optional and the module's completion rule doesn't change.
4. **Graded code is standard-library only.** The lessons show Pydantic and FastAPI, which run in the expedition image, but the Proving Grounds challenges use only the standard library and pytest. No runner or dependency changes.

One decision was mine, and is recorded here for review:

5. **Partial application and exception chaining get their own short lesson.** The brief asked whether an existing Python lesson was a better home. None was:
   - TaskGroup, to_thread and ContextVars are about concurrency, and partial is incidental there.
   - When the Posse Falls Apart (ExceptionGroup and except*) was the closest fit for chaining. It was rejected: it is about several simultaneous failures, and adding single-exception translation and configured callables would blur its focus and lengthen a lesson finished in #322.
   - Tools of the Trade (25 minutes) teaches both together because they meet in one place: a configured provider adapter that translates its errors.

## Original inventory

- **Lesson** `lesson-service-boundaries-01`, 55 minutes, six sections:
  1. optimistic concurrency control (SQL, SQLite implementation, stale-version test);
  2. distributed tracing (manual traceparent header);
  3. contract testing (Pydantic model, recorded fixture);
  4. dataclasses (frozen, slotted RadioObservation);
  5. functools.partial;
  6. exception chaining.

  It ended with a 10-minute lab (PATCH /observations/{id} with FastAPI and Pydantic), an interview question and the principle.
- **Simulation** `sim-service-boundaries-01`, "Two Clerks, One Ledger", 4 steps: lost-update, version-check, trace, contract.
- **Quiz** `quiz-service-boundaries-01`, 80%, 7 questions: occ-zero-rows, occ-when, trace-propagation, contract, dataclass-validation, partial, chaining.
- **Challenge:** none.

## Problems found

- **"Optimistic concurrency eliminates locking or waiting" was implied.** The UPDATE still takes a write lock, and SQLite writers wait up to the busy timeout. The new lesson demonstrates the wait (0.3 s) and the `database is locked` error.
- **Lock errors and version conflicts were not distinguished.** A lock timeout raises before the version condition is evaluated, so it is a 503, not a 409.
- **The stale-version test was sequential.** It shows a stale write is refused, not that concurrent writers can't both win.
- **Database fixtures were incomplete.** `with sqlite3.connect()` commits but doesn't close; the examples now use `contextlib.closing`.
- **The traceparent example was presented as tracing.** It is a simplified protocol demonstration: no sampling, no export, no validation. The regex used `$`, which accepts a trailing newline; it now uses `fullmatch`.
- **A recorded fixture was presented as if it caught provider changes.** A static recording can't see a change made after it was recorded.
- **Dataclasses were implied to enforce annotations.** They don't; validation has to be written in `__post_init__`.
- **The lab's tests were not central.** Stale writers, concurrent persistence, rejected writes that change nothing, and version increments are now the required test properties.
- **Correlation IDs were close to being called tracing.** The lab now says plainly that they are not.

## New inventory

| Pos | Slug | Title | Min | Simulation (steps) | Quiz (Qs, pass) | Challenge |
|---|---|---|---|---|---|---|
| 24 | `optimistic-concurrency` | Two Clerks, One Ledger: Optimistic Concurrency Control | 35 | `sim-optimistic-concurrency` Two Clerks, One Ledger (5) | `quiz-optimistic-concurrency` (6, 75%) | `challenge-optimistic-concurrency` (6 tests) |
| 25 | `distributed-tracing` | Following the Signal: Distributed Tracing | 35 | `sim-distributed-tracing` Where Did 115 Milliseconds Go? (5) | `quiz-distributed-tracing` (6, 75%) | `challenge-distributed-tracing` (8) |
| 26 | `service-contracts` | Terms of the Treaty: Service Contracts and Compatibility | 35 | `sim-service-contracts` The Provider Changed the Terms (5) | `quiz-service-contracts` (6, 75%) | `challenge-service-contracts` (8) |
| 27 | `dataclasses-and-value-objects` | Carved in Stone: Dataclasses and Value Objects | 30 | `sim-dataclasses-and-value-objects` The Audit Trail That Rewrote Itself (5) | `quiz-dataclasses-and-value-objects` (6, 75%) | `challenge-dataclasses-and-value-objects` (8) |
| 28 | `configured-callables-and-errors` | Tools of the Trade: Configured Callables and Exception Translation | 25 | `sim-configured-callables-and-errors` Three Wrappers and a Leaky 500 (5) | `quiz-configured-callables-and-errors` (6, 75%) | `challenge-configured-callables-and-errors` (7) |
| 29 | `service-boundaries` | Correct at the Boundary: The Observation Correction Service | 50 | `sim-service-boundaries-01` The Correction Desk (6) | `quiz-service-boundaries-01` (6, 80%) | `challenge-observation-corrections` (9, optional) |

Total: 210 minutes, replacing one 55-minute module. Each duration is inside the brief's range.

## Migration map

| Original | Goes to |
|---|---|
| §1 OCC: sequence diagram, conditional UPDATE, SQLite implementation, stale-version test | Two Clerks, One Ledger, all kept. A lost-update example now comes first, and a concurrent test on independent connections follows the sequential one. The `version-conflict` diagram moves with it. |
| §2 tracing: the POST /predict latency scenario, manual traceparent | Following the Signal. The scenario is kept, with a waterfall and a span tree added. The manual header code is kept and labeled a simplified protocol demonstration. |
| §3 contract testing: the kp_index rename, Pydantic model | Terms of the Treaty, both kept, with the fixture limitation corrected. |
| §4 dataclasses: RadioObservation | Carved in Stone, kept. |
| §5 functools.partial, §6 exception chaining | Tools of the Trade, both kept. The warning that the signal formula is illustrative, not a physical propagation model, is kept. |
| 10-minute lab, interview question, principle | The lab module, expanded to 50 minutes. Same PATCH endpoint, same validation (signal_db −200 to 50, expected_version ≥ 1). The interview question and principle are kept verbatim. |
| Simulation "Two Clerks, One Ledger": steps lost-update, version-check | Reused, as the brief asks, in Two Clerks, One Ledger's new `sim-optimistic-concurrency`, same step ids and title |
| Step trace | Where Did 115 Milliseconds Go?, same step id |
| Step contract (kp_index becomes kp) | The Provider Changed the Terms, steps fixture-green and consumer-contract |
| Quiz occ-zero-rows, occ-when | Two Clerks, One Ledger, same ids |
| Quiz trace-propagation | Following the Signal, same id |
| Quiz contract | Terms of the Treaty, same id |
| Quiz dataclass-validation | Carved in Stone, same id |
| Quiz partial, chaining | Tools of the Trade, same ids |

The lab keeps `sim-service-boundaries-01` and `quiz-service-boundaries-01`, so saved completions still resolve. Their content is new: the simulation follows one correction endpoint through six outcomes, and the quiz has six questions on the combined endpoint. The simulation is renamed "The Correction Desk", since its old title and steps now belong to lesson 24.

## Implementation report

### New and modified files

- **New, for each of the five slugs:** a lesson, simulation, quiz and challenge under `src/content/{lessons,simulations,quizzes,challenges}/`.
- **New runner files, for each of the six challenges:** `starter_*.py`, `tests_*.py` and `tests/reference_solutions/*.py`, registered in `challenges/__init__.py`. `contract/challenges.json` regenerated.
- **Rewritten (same ids):** `src/content/{lessons,simulations,quizzes}/service-boundaries.ts`, and a new `src/content/challenges/observation-corrections.ts`.
- **Diagrams:** `span-tree` (schematic) and `trace-waterfall` (timeline) added to `diagrams.ts` and placed in Following the Signal; `version-conflict` moved to Two Clerks, One Ledger (`presentation.ts`).
- **Wiring:**
  - `registry.ts`, `release.ts` (29), the asset manifest (five `pending-original-art` entries), `placements.json`, and four territory SVGs;
  - `concept-map.ts`, the `editorial-edges.ts` ContextVars/tracing link (now also evidenced by `distributed-tracing`), `reference.ts` lesson links;
  - `bounties.ts` (catalog version 9), `competencies.ts` (derived), the Signals in the Dark route's rationale for the lab;
  - prerequisites and mentions in six later lessons (below);
  - the tests that pin any of these, the e2e Atlas count (64 destinations), and the highlight test, which now allows `http` and `json` blocks. Those render as plain text with a lowercase caption, because the brief rules out changing the shared CodeBlock component.

### Technical corrections

- **Optimistic concurrency:**
  - the lost update is shown before the fix;
  - "optimistic" is explained as not lock-free: the UPDATE takes a write lock, and the wait and the `database is locked` error are demonstrated;
  - SQLite transaction ownership, isolation and `busy_timeout`;
  - affected-row counts and classifying a refused write (missing versus stale) only after it is refused;
  - 409 for the body-version contract; 412 and If-Match introduced conceptually;
  - conflict policies (re-read and decide, merge, reject);
  - sequential stale-version tests versus concurrent tests on independent connections.
- **Tracing:**
  - logs, metrics and traces compared;
  - spans, trace and span IDs, parent IDs, and inclusive versus exclusive time, with a worked waterfall (115/12, 85/25, 60/60, 18/18 ms);
  - traceparent anatomy, validation (`fullmatch`, all-zero IDs, future versions);
  - the manual implementation labeled a simplified protocol demonstration;
  - ContextVars referenced, not re-taught; context isolation demonstrated;
  - inject and extract across hops, incomplete traces, sampling, and export;
  - OpenTelemetry introduced conceptually.
- **Contracts:**
  - runtime validation, recorded fixtures, sandbox verification, consumer-driven contracts and end-to-end tests distinguished, with what each can see;
  - a recorded fixture can't detect a later provider change;
  - strict and tolerant readers, additive and breaking changes, numeric coercion (Pydantic's lax and strict modes, verified on 2.14.4), semantic ranges and explicit units;
  - complete fixtures and compatibility tests; provider verification and Pact introduced conceptually.
- **Dataclasses:**
  - generated methods; value equality versus identity;
  - frozen, slots, shallow immutability;
  - `default_factory` versus a shared mutable default;
  - annotations are not validation; `__post_init__` and `replace()`;
  - payloads, values and entities kept apart.
- **Configured callables and errors:**
  - `partial` binding and call-time keyword overrides, a repeated positional argument's TypeError;
  - behavioral tests rather than configuration checks; alternatives to partial (lambdas and their late binding, closures, small classes);
  - a configured provider adapter;
  - `__cause__`, `__context__`, bare `raise` and `from None`;
  - narrow translation, diagnostics in logs and not in responses;
  - links to the cancellation, TaskGroup and circuit-breaker lessons for which exceptions must not be translated.
- **Lab:**
  - the request, response, persistence, conflict and failure contracts written out;
  - one atomic conditional UPDATE; missing, stale and database failures distinguished;
  - structured events (corrected, conflict, failed) with the request ID, logged after commit;
  - correlation IDs explicitly not called tracing;
  - the four central test properties, with a FastAPI wiring example and the tests run through TestClient;
  - independent of the Signal Processing Pipeline lab.

### Diagrams and worked examples

- **Diagrams:** `version-conflict` (moved), `span-tree` and `trace-waterfall` (new), each with a prose description and checked against the lesson text by the diagram tests.
- **traceparent anatomy:** a labeled breakdown in text rather than an ASCII pointer diagram, which could misalign.
- **Executable examples:** every example was run and its output checked against the text, in six scratch directories, one per module. This includes the Pydantic and FastAPI examples, run in the runner's virtual environment.

### Labs

Each reference solution passes and each starter fails. Each challenge rejects flawed versions; 51 were tried in all, each failing at least one test:

- **Two Clerks, One Ledger (6):** read-then-write, ignoring the row count, no increment, no commit, every refusal reported as a conflict, a catch-all that turns lock errors into conflicts.
- **Following the Signal (8):** no header validation, case-sensitive hex, a module-level global instead of a ContextVar, no reset, a new trace per hop, a span reusing its parent's ID, a parent recording its own ID, ignoring the sampled flag.
- **Terms of the Treaty (9):** silent coercion, bools accepted as numbers, naive timestamps accepted, no range check, units ignored, stopping at the first problem, forbidding extra fields, flagging additions as breaking, treating every field as used.
- **Carved in Stone (10):** not frozen, no slots, no normalization, bools accepted as numbers, tags as a mutable list, `replace` that skips validation or mutates, a partial update, a shared history list, an entity compared by value.
- **Tools of the Trade (9):** every error a 500, a broad `except`, no chaining, `from None`, the cause in the public title, a leaky title, lists accepted as JSON objects, no keyword override, one try around everything.
- **The lab (9):** read-then-write, no increment, no commit, a missing record reported as a conflict, success logged before the write, a bool accepted as a version, a case-sensitive request-ID header, only the first invalid field reported, a busy database reported as a leaky 500.

The concurrency tests are deterministic. A `sqlite3.Connection` subclass routes every SELECT through a cursor that waits on a two-party `threading.Barrier`, so a read-then-write version fails every time (15 of 15 repeated runs) instead of only under unlucky scheduling. Waits are bounded, so a flawed version fails instead of stalling the run.

### Runner capability findings

The Proving Grounds sandbox runs Python 3.12 with pytest and nothing else. It allows threads (64 processes), 128 MB of memory, and a 16 MB tmpfs at `/tmp`, so concurrent SQLite on a real database file is gradable there. Pydantic and FastAPI exist only in the expedition image. So the graded challenges use the standard library only. The lab's challenge grades the same endpoint as a framework-free `handle_patch(conn, observation_id, body, headers, log)` function, and the lesson shows the FastAPI wiring around it. The brief allowed tracing and external contract verification to stay optional in the lab; tracing is graded in lesson 25's own challenge instead.

### Prerequisites and navigation

| Lesson | Prerequisites |
|---|---|
| Two Clerks, One Ledger | The Stale Marshal, Duplicate Writes, No Taking It Back |
| Following the Signal | ContextVars: Trace the Outlaws |
| Terms of the Treaty | A Badge Without a Bloodline |
| Carved in Stone | Terms of the Treaty |
| Tools of the Trade | When the Posse Falls Apart |
| The lab | The five new lessons |

Six later lessons named the old title as a prerequisite. Each now names the lesson that holds what it builds on:

- Atomicity Has Boundaries: the lab, keeping the brief's transition into the outbox lessons;
- Copies Have Obligations, The Last Item Problem and The Snapshot Smuggler: Two Clerks, One Ledger;
- The Green Dashboard Incident: Following the Signal;
- The Two-Version Frontier: Terms of the Treaty.

Text mentions in The Missing Supply Crate, The Last Item Problem, The Snapshot Smuggler and Recovery Is the Normal Path now name the specific new lesson. The matching bounty requirements moved with them.

Previous/next navigation follows registry order. Each lesson's debrief names the next one.

### Progress compatibility

- **Saved progress:** keyed by slug. The lab keeps its slug, lesson id, simulation id and quiz id.
- **Lab completion:** its challenge is optional, so its completion percentage is unchanged.
- **Quiz passes:** earlier passes stay passed.
- **Credentials:** passport definitions are drafts. The moved quiz items now point at their new lessons, and the derived lists were recomputed as in issue 322. C-LO-02 (trace and log correlation) gains practical work in a second activity, the tracing challenge, so its Demonstrated level is now available. Only C-XT-05 is still unavailable. (`docs/design/phase6-taxonomy.md` still lists the original seven; it was already out of date after issues 287 and 325.)

### Signals in the Dark route (owner-approved deviation from the kit)

The route "Diagnose failures using evidence" promised traces across service boundaries, and listed Correct at the Boundary for them. After the split, tracing lives in Following the Signal, and the lab teaches correct writes with request IDs, explicitly not tracing. With the owner's approval, the route and its draft seal now require Following the Signal in the lab's place:

- `docs/design/phase5/expeditions/candidates.json`: `lesson-service-boundaries-01` → `lesson-distributed-tracing`, a deliberate change to a kit input, so the route test still pins routes to the kit;
- `src/content/atlas/routes.ts`: the step and its rationale;
- `src/passport/definitions/seals.ts`: `seal-signals-in-the-dark`'s requirement, as version 2, following the file's rule that a route change is a new seal version. The seal is still a draft that nobody has earned, so no credential changes.

Following the Signal is primary for C-LO-02 (trace and log correlation), which the route builds, and is the prerequisite of The Green Dashboard Incident, later on the same route.

### Remaining limitations

- **Art:** the five new lessons use `pending-original-art` placeholders.
- **Bounty prerequisites:** a bounty requires at most four lessons. Both lab bounties leave out Terms of the Treaty, which Carved in Stone already requires. The challenge bounty also requires its own lesson, so it leaves out Following the Signal, since its graded code uses request IDs, not traces.
- **`http` and `json` code blocks** show lowercase captions, as described above.

### Budgets

With owner approval, three budgets were raised:

- **Progress** (ADR 0004 §8): a worst-case year measured 815,849 bytes (796.7 KB) against 750 KB. Raised to 900 KB.
- **Sync** (ADR 0004 §8): a heavy year's first sync was 4,267 rows against 4,000. Raised to 4,600.
- **Atlas payload** (gate E, `e2e/atlas-journey.spec.ts`): the whole `/atlas` page measured 806,615 bytes gzipped against 750 KB. The Atlas's own assets are about 30 KB; the rest is the shared bundle, which carries every lesson. Raised to 850 KB. #405 splits lesson content out of the shared bundle, so the kit's 750 KB can be restored.

The registry baseline and the 11 changed screenshots (8 Bounty Board, 3 home) were regenerated with the same approval.
