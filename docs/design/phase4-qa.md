# 7.4 Fault Injection Labs: QA and release report (#107)

This is Gate G for the Fault Injection Labs, on `phase_7a/7a.0` at `61fa25d` (after #321 merged, 2026-12-14). It maps every item in the kit's release acceptance (`docs/design/phase4/testing/ACCEPTANCE.md`) and every QA task, P4-09-01 to P4-09-12, to its evidence. Gaps found during QA are closed in this PR; the list is at the end.

## Commands, versions and outcomes (P4-09-12)

Versions:
- Node 22.23.4
- Playwright 1.65.2 (the image `mcr.microsoft.com/playwright:v1.65.2-noble` for visual)
- Vitest 5.1.0
- Vite 8.3.8
- React 19.3.1
- Engine `ENGINE_VERSION` 7.4.0

| Check | Command | Result |
|---|---|---|
| Lint | `npx eslint . --ignore-pattern '.claude/**' --ignore-pattern 'prototypes/**'` | pass |
| Types | `npx tsc -b` | pass |
| Unit | `npx vitest run` | 98 files, 1950 tests passed |
| Build | `npx vite build` | pass |
| End to end | `npx playwright test` (projects: desktop, mobile, desktop-midnight, mobile-midnight) | 1491 passed, 311 skipped (by design: per-project skips and the opt-in benchmark and baseline specs) |
| Visual | `sh e2e/visual-docker.sh` (CI: "Visual regression") | run in CI; the 16 new baselines come from its Docker image and need owner approval before they're committed |
| Engine benchmark | `ENGINE_BENCH=1 npx playwright test e2e/engine-benchmark.spec.ts --project=desktop` | 22 passed; numbers below |

**Not run locally:** the runner and learner log API suites, and the container jobs (runc and runsc). This PR changes none of their code, and CI runs them on every PR.

## Release acceptance

### Regression

| Item | Evidence |
|---|---|
| The existing test baseline passes | The full suite above. `registry-baseline.test.ts` pins every module, activity, quiz key and simulation step count; its only 7.4 change is the six new lab ids (#318, approved). |
| Routes, guided steps, grading and completion unchanged | `lab-integration.test.tsx` (#106): every guided simulation plays from "Ready to begin" to its last step; lab runs of every status and goal outcome leave `getLessonCompletion` unchanged for all 11 lab lessons. `proving-grounds.spec.ts` (grading) and `learner-journey.spec.ts` (all lessons) pass. `failure-range.spec.ts`: a saved run doesn't complete the lesson. |
| Missing labs render no empty modes | `lab-integration.test.tsx` "shows no lab mode, and no empty one, on a lesson without a lab", and each lab-less lesson's `/lab` goes to its Field Manual. `workspace.test.tsx` "draws mode tabs only when there is more than one mode". |

### Determinism (P4-09-01, P4-09-02, P4-09-06)

| Item | Evidence |
|---|---|
| Same versions, seed, config and commands give identical events, state, metrics and assertions across repeated runs | `engine-core.test.ts` "golden engine trace": matches the committed trace and is identical event by event across runs. `engine.test.ts` "is deterministic for the same seed and controls" and "records mid-run control changes and replays them identically". Each pilot's golden fixture (`src/content/labs/__golden__/`) pins trace hash, event count, final readings and every assertion for each scenario (`pilots.test.ts`). |
| Identical between worker and direct core | `worker.test.ts` "gives the same run as the core called directly, commands at the same boundaries" and "over the in-process transport, gives the same run as the core called directly". In the browser: `failure-range.spec.ts` "runs in a Web Worker and gives exactly the run the engine core gives" (trace hash and event count). |
| No wall clock in model decisions | New: `engine-core.test.ts` "reads no clock, timer or unseeded randomness anywhere a run is decided": no `Date`, `performance.now`, `Math.random` or timers in any engine file outside the worker. The worker host and controller use timers only to yield and for the watchdog. |
| Tie fixture | `engine-core.test.ts` "a response at the exact deadline wins over the timeout" and "orders fault transitions, responses, timeouts and dispatch at one instant". |
| Retroactive-event rejection | `engine-core.test.ts` "rejects retroactive events: the past, and an earlier priority at the current instant"; `engine.test.ts` "rejects events in the past or out of priority order". |
| Replay equivalence | `records.test.ts` "gives every lab …" (re-execution), "round trips: import re-executes and reproduces identical results"; `telemetry.test.ts` "property: replay reproduces a direct run at any ordinal, forward and back (30 seeds)". |

### Property tests (P4-09-03, P4-09-04)

All property tests use seeded loops and put the failing seed in the assertion message (`engine-core.test.ts` header).

| Property | Test |
|---|---|
| Queue ordering and monotonic time | `engine-core.test.ts` "property: pops in (time, priority, sequence) order with monotonic time, cancellations included" |
| Independent random streams | `engine-core.test.ts` "property: draws from other streams never shift a stream", "consuming one stream never shifts another" |
| Model invariants | One per pilot model: `phantom-post.test.ts` (at most one row per operation), `half-open-stampede.test.ts` (probe limit, reopen, no early close), `posse-stays-together.test.ts` (no active rider after scope exit), `retry-stampede.test.ts` (attempt bound, nothing lost), `poisoned-dispatch.test.ts` (nothing lost, bounded attempts on bad messages), `silent-outpost.test.ts` (only the fallback on the cause meets the objectives); `engine.test.ts` "keeps its invariants at every event" (Overloaded Outpost) |
| Fault isolation | `service-call.test.ts` "property: faults on Alpha never change a single Bravo call"; `faults.test.ts` "target isolation (P4-03-03)" and "a run without faults is exactly the run it was before faults existed" |

### Pilots (P4-09-05)

| Item | Evidence |
|---|---|
| Reviewed baseline, failure and mitigation traces | Golden fixtures for all six pilots, pinned by `pilots.test.ts`: the baseline fails no check, the failure fails at least one, the mitigation passes all. Numbers signed off by the owner (#318, recorded in #319). |
| Assumptions, units and assertion evidence | Model assumptions approved by the owner on 2026-12-13 (`phase4-models.md`, "Model review" parts 1 to 4). `pilots.test.ts` checks every assertion states its assumptions and every metric has a unit or a description. `records.test.ts` "safety fails on an observed counterexample and cites its event". |
| Incomplete horizons never pass liveness | `pilots.test.ts` "a run cut short never passes a non-safety check" (each pilot); `records.test.ts` "a run stopped early leaves unobserved assertions inconclusive" and "budget exhaustion makes unobserved assertions inconclusive". |
| The incident cause stays hidden until the reveal | `workspace.test.tsx` "Incident Drill" tests (fault rows, scenarios, report and comparison); new in the browser: `lab-journey.spec.ts` "the incident drill hides the cause until the reveal, then the fix that names it works". |

### Runtime and worker (P4-09-08, P4-09-09)

| Item | Evidence |
|---|---|
| Commands validated and recorded at the boundary | `worker.test.ts` "rejects malformed, stale, illegal and invalid commands without applying them", "acknowledges every command exactly once, including the ones it rejects"; `faults.test.ts` "a runtime fault starting now applies at this boundary, is recorded, and replays identically". |
| Pause, step, reset, cancel and stale messages | `worker.test.ts` "step processes exactly one event", "runs in bounded batches, yielding between them, and pauses at an event boundary", "cancel is final", "reset terminates the engine, bumps the generation and discards late messages", "says nothing after it is terminated"; `workspace.test.tsx` cancel and restart. New in the browser: `lab-journey.spec.ts` "configure, run, pause, step, inject a fault, inspect history, cancel and reset". |
| Inspection cannot change live state | `telemetry.test.ts` "inspecting never changes the live run, which carries on exactly as if never inspected"; `history.test.tsx` "inspects an earlier event without changing the live run, then returns to live"; in the browser, the journey returns to live at the same moment. |
| Budget exhaustion explicit, no orphan worker or UI freeze | `engine-core.test.ts` "budgets: each stops the run explicitly"; `worker.test.ts` "stops explicitly when a budget runs out, with nothing left running"; the watchdog tests. Runs execute in bounded batches that yield, so the page stays responsive. Leaving a running lab closes its Web Worker: `failure-range.spec.ts` (#106) and `lab-journey.spec.ts`. |
| Memory and throughput measured | Below. |

### Records (P4-09-07)

| Item | Evidence |
|---|---|
| Import rejects oversized, malformed, incompatible and unregistered data | `records.test.ts` "rejects oversized, deeply nested and malformed files, each with a clear message", "rejects incompatible versions, other labs and unregistered models, without converting", "rejects illegal commands"; `records-ui.test.tsx` rejects an over-limit file without reading it. |
| Re-execution verifies results | `records.test.ts` "ignores a tampered verdict in favour of re-execution"; `records-ui.test.tsx` shows the mismatch. |
| Export/import round trip | `records.test.ts` "round trips"; new in the browser: `lab-journey.spec.ts` downloads a record and imports it back ("Imported and re-executed: the results match the file"). |
| Comparison warns on incompatible workloads and zero denominators | `records.test.ts` "gives no relative change from a zero baseline, and no change without data", "warns on a different workload, and refuses different models or engines". |

### Playwright journey and accessibility (P4-09-10, P4-09-11)

| Item | Evidence |
|---|---|
| Guided and experimental modes | New: `lab-journey.spec.ts` "guided and experimental modes link to each other". |
| Configure, run, pause, step; inject a fault; inspect history and return to live; cancel and reset; navigate away | New: `lab-journey.spec.ts` (desktop and mobile). Navigating away: "leaving mid-run cancels cleanly, and the lab starts fresh on return". |
| Compare; export and import | New: `lab-journey.spec.ts` "compare a changed run, then export a record and import it back". |
| Incident pilot diagnosis | New: `lab-journey.spec.ts` incident drill test. |
| 320, 768, 1024 and 1440 px in both themes | `lab-workspace.spec.ts` (layout at each width in both themes, section links on a phone); `accessibility.spec.ts` axe on every lab before, during and after a run, in both themes, and reflow without horizontal scroll; visual baselines at 360, 768, 1024 and 1440 px in both themes for three labs (below). |
| Keyboard focus, labels, chart alternatives | `workspace.test.tsx` "are labelled native controls with units, bounds and a reason when disabled"; sparklines have a "Readings over time, one row per sample" table and the system state is available as text ("System state as text"); `quality.spec.ts` keyboard walkthrough and focus ring. |
| Reduced motion | `quality.spec.ts` "reduced motion". Lab playback is driven by the virtual clock, not CSS animation. |
| No fabricated metrics | `telemetry.test.ts` "every metric that moved in each lab traces to the events that moved it"; goals judge "no-data" or "not-evaluated" rather than passing (`engine.test.ts`). |

## Screenshots

Visual baselines, committed in `e2e/__screenshots__/` and compared in CI in the pinned Docker image, at 360, 768, 1024 and 1440 px in High Noon and Midnight:
- `lab-*`: The Last Item Problem after a run (since #314);
- `lab-phantom-post-*`: the vertical-slice pilot after a run (new);
- `lab-incident-drill-*`: The Silent Outpost after "Reveal the cause" (new).

The 360 px shots are the mobile evidence and the 1440 px shots the desktop evidence.

## Performance (memory and throughput)

`e2e/engine-benchmark.spec.ts`, 2026-12-14, Chromium through the real Web Worker. Each lab is skipped to its end three times; the median is shown. "4× slower CPU" is Chromium CPU throttling, a stand-in for a mid-range phone, not a real device. The page heap is the larger of the two runs.

| Lab | Events | Median skip | Median skip, 4× slower CPU | Events/s, 4× slower CPU | Page heap |
|---|---:|---:|---:|---:|---:|
| `cache-creek-lab` | 7,948 | 66 ms | 280 ms | 28,487 | 47.6 MiB |
| `checkpoint-paradox-lab` | 3,010 | 48 ms | 201 ms | 16,359 | 28.3 MiB |
| `half-open-stampede` | 2,371 | 70 ms | 207 ms | 13,549 | 31.4 MiB |
| `last-item-lab` | 395 | 77 ms | 179 ms | 2,633 | 26.7 MiB |
| `lease-expiration-lab` | 361 | 64 ms | 189 ms | 2,542 | 14.8 MiB |
| `overloaded-outpost-lab` | 7,215 | 73 ms | 225 ms | 32,945 | 33.6 MiB |
| `phantom-post` | 104 | 60 ms | 194 ms | 698 | 31.1 MiB |
| `poisoned-dispatch` | 2,470 | 64 ms | 227 ms | 14,195 | 36.7 MiB |
| `posse-stays-together` | 61 | 63 ms | 185 ms | 433 | 25.7 MiB |
| `retry-stampede` | 4,362 | 75 ms | 308 ms | 14,736 | 33.7 MiB |
| `silent-outpost` | 15,057 | 166 ms | 431 ms | 35,262 | 26.7 MiB |

Every lab stays well inside the run budgets (25,000 processed events; the largest, The Silent Outpost, processes 15,057). The slowest skip to end is 431 ms (`silent-outpost`) at 4× slower CPU. The page heap stays under 50 MiB, against the 32 MiB retained-state budget per run, which the engine counts itself (`engine-core.test.ts` "counts retained bytes as samples and commands accumulate").

## Acceptance criteria

- **Every item above has evidence:** yes. Real-device measurements are a stand-in (CPU throttling), as in #102.
- **A release report with commands and results, screenshots, performance measurements, reviewed fixtures and open blockers:** this document.
- **No release claim with a failed gate:** every gate, A to G, is passed: A (#101, #243), B (#102), C to F (#103, #104, #105, #87, #90), integration (#106) and G (this report). The visual check passes once the 16 new baselines are approved and committed; until then this PR's visual job fails by design, on the new shots only.

## Findings

| Finding | Severity | Status |
|---|---|---|
| No browser test of the full lab journey (inspect, compare, export and import, cancel, reset, incident diagnosis) | Low (test coverage) | Fixed in this PR: `e2e/lab-journey.spec.ts` |
| No test that model decisions don't read a clock | Low (test coverage) | Fixed in this PR: `engine-core.test.ts` |
| Visual baselines covered one lab | Low (test coverage) | Fixed in this PR: the Phantom POST and the Incident Drill (16 baselines, owner approval required) |
| `phase4-models.md` gave the kit's territory for three pilots, not the #241 decision | Low (docs) | Fixed in this PR: `taskgroup` → The Forge, `retries-and-shutdown` → Breaker Ridge, `poison-messages-and-shedding` → Signal Basin |
| #106 asked for lab status under its own storage key; the approved contract (#242) keeps `labRuns` inside lesson progress, apart from completion | Info | Contract followed; completion never reads `labRuns` (tested). A move would be a separate decision. |
| The Incident Drill's event log still shows an unnamed "engine fault-activate" event before the reveal | Low | Open; the cause's type and target are hidden. Raised with the owner in #320. |

## Deferred work and open items

- **#254:** the screen-reader pass at the end of Phase 7 (as in 7.2 and 7.3).
- **Real-device measurements:** throttled Chromium stands in, as in #102.

## Sign-off

Ready for owner sign-off once the new visual baselines are approved.
