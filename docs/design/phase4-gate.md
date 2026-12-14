# 7.4 architecture gate: Fault Injection Labs (#101)

Gate A for sub-phase 7.4. Recorded 2026-12-08 against `phase_7/7.0` at `bf67a72`. It audits the lab engine that already exists, reconciles the kit's six pilots with the repository, and drafts the contracts 7.4 must freeze before build work. It changes no product code.

Sources: the [7.4 kit](phase4/README.md), [DESIGN-FREEZE](phase4/docs/DESIGN-FREEZE.md), [ENGINE](phase4/docs/ENGINE.md), [CONTRACTS](phase4/docs/CONTRACTS.md), [RECORDS](phase4/docs/RECORDS.md), [pilot-inventory.csv](phase4/docs/pilot-inventory.csv), and [ADR 0002](../adr/0002-interactive-simulations.md), the #49 decision this gate starts from.

**Status: decisions made (#241 and #242, 2026-12-08); contracts approved.** Building 7.4 now needs only 7.3 signed off (#100), because the Systems Lab shell is #98.

## #49 / #40: resolved

Decided on 2026-12-05 and recorded in ADR 0002. #49 shipped first as a small engine built to the 7.4 contracts, and 7.4 **extends that code rather than replacing it**. #49 and #40 are closed. There is one simulation system: `src/engine/`. The guided `SimulationPlayer` stays for lessons without a lab.

## P4-01-01 Repository audit

| Area | State on `phase_7/7.0` |
|---|---|
| Engine core | `src/engine/`: a pure TypeScript scheduler (integer virtual ms; ordered by time, priority, then sequence; scheduling into the past is rejected), seeded named streams (`fnv1a-mulberry32/1`), `SimulationRun` with `step()` and `advanceTo()`, and goals |
| Budgets | `DEFAULT_BUDGETS`: 25,000 processed events, 10,000 pending, 600,000 virtual ms. These are the kit's numbers. Exhaustion stops the run with an explicit `budget-exhausted` status |
| Model registry | An allowlist of **5 models**, each `id@version`. Unknown ids or versions throw. Controls are validated at the engine boundary |
| Labs | **5 data-only labs** (`LabSchema`, `.strict()`), one per lesson: `overloaded-outpost`, `expiring-claim`, `vanishing-checkpoint`, `cache-creek`, `last-item` |
| Run record | model id and version, PRNG algorithm, seed, duration, initial controls, ordered commands (`atMs`, `ordinal`), status, processed events, trace hash. Stored per lesson as `labRuns` (the last few), **separate from completion** |
| Player | `LabPlayer` with run, pause, step, skip, speed and restart, plus sparklines and announcements on pause, step and finish |
| Not built (deferred by ADR 0002) | Web Worker transport, run generations and command acknowledgement; topology view; fault-injection commands; replay cursor; comparison; report export and import; model-specific event schemas |
| Packages | React 19.3, Zod 4.6, Vite (Rolldown) with native `new Worker(new URL(...), { type: "module" })` support. **No new dependency is needed** for the worker |

**So 7.4 is mostly an extension:** fault injection, observability, records and import/export, the workspace, and the worker. It isn't a new engine.

## P4-01-02 Baseline

- **Engine tests** (`src/engine/engine.test.ts`) pin determinism: every registered lab reproduces its trace hash from its own seed and settings, and mid-run control changes replay identically. They also cover ordering, budgets, past-scheduling and control validation. Four models have their own behaviour tests.
- **Visual:** the 120 baselines from #80. The lab page isn't among them. #107 should add `lab-*` baselines when the 7.4 workspace lands.
- **Playwright:** `e2e/failure-range.spec.ts` covers the lab player journeys.

## P4-01-03 The six pilots

None of the kit's six pilot labs exists yet. Each needs a **new model**. The five existing labs are different lessons, so 7.4 starts with 11 labs on 11 lessons.

| Pilot lab | Lesson | Kit territory | 7.2 art family (merged) | Model needed |
|---|---|---|---|---|
| `half-open-stampede` | `recovery-stampede` | Breaker Ridge | Breaker Ridge | breaker with a half-open probe |
| `phantom-post` | `duplicate-writes` | Phantom Flats | Phantom Flats | idempotency and retried commits |
| `posse-stays-together` | `taskgroup` | Deadlock Canyon | **Forge** | structured cancellation |
| `retry-stampede` | `retries-and-shutdown` | Signal Basin | **Breaker Ridge** | retries, backoff and jitter |
| `silent-outpost` | `green-dashboard` | The Last Outpost | The Last Outpost | incident drill with misleading telemetry |
| `poisoned-dispatch` | `poison-messages-and-shedding` | The Forge | **Signal Basin** | poison queue and shedding |

**Three territory conflicts.** The kit asks for one territory per lesson, used in 7.2 art, the 7.4 pilots and the 7.5 graph. The art is merged, and **#241 decided (owner, 2026-12-08) that the art families govern**: `taskgroup` → Forge, `retries-and-shutdown` → Breaker Ridge, `poison-messages-and-shedding` → Signal Basin. The pilots use these territories, not the kit's.

## P4-01-04 Directory and ownership

| Workstream | Ticket | Owns |
|---|---|---|
| Engine | #102 | `src/engine/` core: scheduler, random, run, budgets, worker protocol and the controller (`src/engine/worker/`, new) |
| Models | #103 | `src/engine/models/` and the registry, one model per file with a determinism test |
| Observability | #104 | `src/engine/telemetry/` (new): event log, metrics, traces, state history |
| Records | #105 | `src/engine/records/` (new): record schema, assertions, comparison, export and import with re-execution |
| Workspace | #87 | `src/components/labs/`: modes, topology, fault and execution controls, report shell |
| Content | #90 | `src/content/labs/` lab definitions and the six pilots' copy |
| Integration | #106 | lab routes and the lesson registry hook-up (owner-approved shared files) |
| QA | #107 | `e2e/` lab journeys and `lab-*` baselines |

## P4-01-05 to -07 Contracts (approved in #242, 2026-12-08)

### Model registry
This is ADR 0002's registry, kept:
- models are allowlisted by `id@version`, and unknown ids or versions are rejected with an explanation;
- a model **declares** its controls (range or choice; mutable or fixed, and in which modes), its metrics, and from 7.4 its **fault types** (target, parameters, bounds);
- lab data only names a model. It never carries code, and nothing is loaded dynamically.

### Worker protocol (new)
- **Messages:** every message carries `runGeneration` and a `commandId`. The commands are `initialize`, `run`, `pause`, `step`, `reset`, `inject`, `inspect`, `cancel` and `export`.
- **Acknowledgement:** the worker acknowledges each command **exactly once**, either `{ ok, eventOrdinal, snapshot? }` or `{ error, reason }`. Stale generations, malformed messages and illegal commands are rejected, never applied.
- **Event boundaries:** commands apply at the next event boundary, and are recorded with `atMs` and `ordinal` as today, so replay applies them at the same boundary.
- **Reset** terminates the worker and increments the generation. Late messages from the old generation are discarded.
- **Watchdog:** a timeout ends an unresponsive worker. That's an external termination, recorded as such, never as model output.
- **Transport:** the controller has the same interface whether the engine runs in a Web Worker or in-process. Tests run in-process. **Decided in #242:** the Web Worker transport is used in the browser from Gate B, as the kit specifies; tests stay in-process.

### Record and budgets
- The record is **versioned JSON**, extending today's run record: `schemaVersion`, `engineVersion`, `labId`/`labVersion`, model version, PRNG, seed, initial config, ordered commands, and termination reason as **inputs**; events, metrics, assertions and final state as **derived results**.
- **Import** checks the size (10 MB) before parsing, then depth and array limits, the Zod schema, registry compatibility and command legality. It then **re-executes the inputs** and compares the normalised results. Imported verdicts are never trusted. Incompatible versions are rejected with an explanation, never silently migrated.
- **Budgets:** the engine's current three, plus 30 nodes, one active run, two retained comparison records, and 32 MiB of retained state per run (counted incrementally).
- **Assertions** have four states: not evaluated, failed, passed (on observed execution only), and inconclusive. Budget exhaustion makes unobserved assertions inconclusive.
- Lab results **never** change mission completion. `labRuns` stays separate.

## P4-01-08 Integration gates

The kit's order is kept:
- B: engine and worker;
- C: **Phantom POST** vertical slice, end to end on one pilot;
- D: breaker (half-open stampede);
- E: concurrency, retries and poison queue;
- F: The Silent Outpost incident drill;
- G: release (#107).

**The five existing labs** move onto the 7.4 workspace at Gate C, as regression coverage for the extended engine.

## P4-08 Labs in lessons (#106)

All 11 labs are registered by lesson slug (`src/content/labs/index.ts`). `src/components/learning/lab-integration.test.tsx` covers each task:

| Task | How it holds |
|---|---|
| P4-08-01 Guided player regression | Every lesson with a guided simulation still plays it from "Ready to begin" to its last step. |
| P4-08-02 Optional lab registry | 11 labs, each on a real lesson. The Fault Injection Lab activity appears exactly on those lessons. |
| P4-08-03 Route integration | Each lab opens at `/lessons/:slug/lab`. |
| P4-08-04 Missing lab fallback | A lesson without a lab shows no lab mode (and no empty one). Its `/lab` goes to the Field Manual. |
| P4-08-05 Separate lab status | Runs are saved as `labRuns` on the lesson's progress, as this gate's contract specifies. No completion field reads them. |
| P4-08-06 Preserve completion | For every lab lesson, runs of every status and goal outcome leave `getLessonCompletion` unchanged. |
| P4-08-07 Navigation continuity | Leaving a running lab terminates its engine: in-process in the unit test, and the real Web Worker closes in `e2e/failure-range.spec.ts`. |

## Open decisions

| Ticket | Decision |
|---|---|
| #100 | 7.3 sign-off (the Systems Lab shell) |
| #241 | Territories for `taskgroup`, `retries-and-shutdown` and `poison-messages-and-shedding`: **decided 2026-12-08, art families govern** |
| #242 | Contracts, worker timing and pilot scope: **decided 2026-12-08**: contracts as drafted; worker from Gate B with in-process tests; the six kit pilots as new labs plus the five existing labs as regression coverage (11 in all) |
