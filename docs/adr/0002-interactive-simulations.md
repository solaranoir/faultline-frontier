# 0002: Interactive simulations (the Failure Range)

- Status: accepted, 2026-12-05
- Issues: #49 (capability), #40 (first lab), #101 (7.4 gate)

## Context
The guided `SimulationPlayer` steps through authored states. Several modules need learners to *drive* a system: change load and policy, then watch the effects. The Phase 7.4 design kit (`docs/design/phase4/docs/ENGINE.md`, `CONTRACTS.md`) specifies a larger engine for this, with a worker, topology, replay, comparison and reports. 7.4 comes after 7.1–7.3, but the roadmap's Phase 3 (the Failure Range) needs interactive labs now.

## Decision
Ship a small engine now that follows the 7.4 contracts, so 7.4 extends this code instead of replacing it. (Decided on #49 and recorded on #101.)

- **Pure TypeScript core** (`src/engine/`) with no React, DOM, network, wall clock or `Math.random`.
- **Scheduler:** integer virtual milliseconds, ordered by time, then priority, then insertion sequence. Scheduling into the past is rejected. Proposed priorities: responses 10, timeouts 20, new work 30, engine sampling 90, so a response at the exact deadline wins.
- **Randomness:** named, seeded streams (`fnv1a-mulberry32/1`, recorded in every run record), so adding a draw in one stream never shifts another.
- **Models** are registered under an ID and version in an allowlist (`src/engine/registry.ts`). They declare their controls (range or choice) and metrics. Control values are validated at the engine boundary: unknown, out-of-range and off-step values are rejected.
- **Labs are data only** (`LabSchema`, `.strict()`): a model reference, seed, duration, initial controls, goals, suggested experiments, and the metrics to highlight (sparklines and announcements). Nothing in a lab is executed. A lesson without a lab keeps its guided simulation.
- **Runs:** `step()` processes one event, and `advanceTo()` processes a bounded batch so the UI can yield between batches. Control changes are applied at an event boundary and recorded with their virtual time and event ordinal. Each run produces a record (model version, seed, algorithm, commands, status and trace hash), and the same inputs give the same hash.
- **Budgets** use the 7.4 numbers (25,000 events, 10,000 pending, 600,000 virtual ms). A run that exhausts one stops with an explicit status, and its goals are not judged.
- **Telemetry** is sampled by engine events every virtual second. The UI only renders samples and never computes chart values. Empty samples show as "no data", never as zero.
- **Goals** are judged on the final metrics of a completed run: met, not met, no data, or not evaluated.
- **Learning adapter:** lab status is kept apart from lesson completion, as 7.4 requires. The lab shows in the activity strip, without a completion check.
- **Player:** run, pause, step one second, skip to end, speed (presentation only), and restart with the same seed. Pending settings are shown separately from applied ones. Announcements happen on pause, step and finish, not every tick. Sliders expose their values with units, and nothing animates.

## Deferred to 7.4
- The Web Worker, run generations and command acknowledgements. Runs currently execute on the main thread in bounded batches of up to 5,000 events. The 40-second Overloaded Outpost lab needs at most about 13,500 events across its control range (measured: 60 req/s, 1 worker, queue 200, backoff and skipping on), and a full run takes about 15 ms on a laptop. That is well under the 25,000-event budget.
- Topology view, fault-injection commands, replay cursor, comparison of two runs, and report export.
- Model-specific discriminated event schemas. Events are typed per model in TypeScript, but not yet schema-validated at a boundary, because nothing outside the engine produces them.

## Consequences
- New labs need a model (code, reviewed) plus a lab definition (data). #43 (lease expiration) and #44 (checkpoint paradox) can each be added this way.
- 7.4's Gate A (#101) starts from these contracts and adds the worker protocol around `SimulationRun`.
