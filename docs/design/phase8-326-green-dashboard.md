# Issue 326: The Green Dashboard Incident, refocused

Brief: `refactors/greendash.md`. Branch `phase_8/326-green-dashboard`, from main after PR #411.

## Decisions (confirmed by the owner, 2026-12-23)

1. **Structure: two new lessons, two extensions.** The Burning Ledger (`error-budgets`) and Follow the Freight (`queue-tracing`) are new lessons. Timing Every Outcome extends Configured Callables (`configured-callables-and-errors`). The Mock That Lied extends Service Contracts (`service-contracts`). Green Dashboard's `trace` and `autospec` quiz questions move to the matching lessons.
2. **Placement: the same pattern as issues 338 and 329.** The new lessons go at trail positions 37 and 38, and `green-dashboard` (same slug, same challenge) moves to 39. `READY_LESSON_COUNT` goes from 36 to 39. Each new lesson has a required graded challenge that uses only the standard library.
3. **Grading unchanged.** Green Dashboard's learner-facing tests, instructions and verdicts stay as they are. Only the runner's own checks get stronger: negative controls and an independent reference model. The lesson now documents the contracts the tests already enforce.

Mission art for the two new lessons needs a new art ticket, proposed in the PR. Until then they use The Last Outpost's family fallback.

## Original inventory

- **Lesson** `lesson-green-dashboard-01`, version 1, 40 minutes, prerequisites Measured Reactions (lesson 53, not yet ready) and Following the Signal. Six topics in one page:
  1. percentiles;
  2. burn rate;
  3. trace context across a queue;
  4. `perf_counter` timing;
  5. autospec;
  6. a 15-minute lab and a FastAPI bonus.
- **Simulation** `sim-green-dashboard-01`, 5 steps: average, percentiles, closed-loop, open-loop, burn.
- **Quiz** `quiz-green-dashboard-01`, 80%, 6 questions: tail, convention, burn, windows, trace, autospec.
- **Challenge** `challenge-green-dashboard`: `summarize`, `open_loop_latencies`, `burn_rate` and `should_page`, with 6 tests (5 public, 1 hidden randomized).

## Problems found

- **Topic inventory, not an incident.** The page opened with a list of topics. The Outpost scenario and the 100-request dataset were there but carried none of the reasoning.
- **Percentiles had no stated convention.** The answers depend on one (inclusive gives p95 = 101 ms, exclusive 479 ms, nearest-rank 80 ms), and `statistics.quantiles` behaves differently on Python 3.12 and 3.13 for a single value.
- **Nothing said that percentiles can't be averaged**, or that small samples barely constrain p99. Nothing distinguished requests from people.
- **Coordinated omission was named but not derived.** No recurrence was written down, no worked example was given, offered load and achieved throughput weren't separated, and nothing said what a load generator does with requests it cannot send.
- **Burn rate:**
  - the `days_left = 30 / burn` claim assumed an untouched budget and constant traffic, without saying so;
  - 14.4 appeared without a derivation;
  - the AND rule was said to suppress short spikes, but it suppresses only mild ones; a five-minute total outage pages on its own;
  - nothing covered a cleared alert, missing telemetry or low traffic;
  - nothing covered the floating-point boundary: 144 bad in 10,000 computes to 14.3999….
- **Queue tracing:**
  - an in-memory `queue.Queue` was called a process boundary;
  - `parent=None` meant "use whatever is current", so a context-free message would join an unrelated trace;
  - context was never reset between messages;
  - batch links weren't covered, and redelivery and trace identity versus message identity were missing.
- **Privacy used a denylist**, which lets new, renamed and nested fields through, and exception messages too. Nothing said that incoming trace context is not authorization.
- **Timing recorded only successes.** It didn't distinguish elapsed time from CPU time, raised errors from returned business failures, timeouts or cancellation. It used a real clock and a global recorder.
- **Autospec:** spec, spec_set and autospec weren't distinguished, and the page didn't say what autospec can't check: attributes set in `__init__`, types and meaning.

## New inventory

| Trail | Slug | Title | Minutes | Challenge |
|---|---|---|---|---|
| 26 | `service-contracts` | Service Contracts (plus section 9, The Mock That Lied) | 35 → 47 | unchanged |
| 28 | `configured-callables-and-errors` | Configured Callables (plus section 9, Timing Every Outcome) | 25 → 37 | unchanged |
| 37 | `error-budgets` | The Burning Ledger: Error Budgets and Multi-Window Alerting | 30 | `challenge-error-budgets`, required |
| 38 | `queue-tracing` | Follow the Freight: Trace Context Across Queues | 35 | `challenge-queue-tracing`, required |
| 39 | `green-dashboard` | The Green Dashboard Incident: Measuring What Users Experience (version 2) | 40 → 50 | `challenge-green-dashboard`, unchanged |

Each new lesson has the established four parts: the Field Manual page, a five-step Failure Range, a six-question Knowledge Check and a graded challenge.

## Migration map

| Original material | Now in |
|---|---|
| Percentiles, the mean and the tail | Green Dashboard section 2, plus sections 1 and 3 (populations, aggregation) |
| Closed-loop vs open-loop | Green Dashboard section 4, worked example and stall |
| Burn rate, 14.4, two windows | The Burning Ledger sections 3–7; Green Dashboard section 7 uses the result |
| Trace context across a queue | Follow the Freight; Green Dashboard section 7 refers to it |
| `perf_counter` timing | Configured Callables section 9; Green Dashboard section 6 keeps a short version |
| autospec | Service Contracts section 9 |
| Quiz `trace` | `quiz-queue-tracing`, same id, explanation now qualifies business identifiers |
| Quiz `autospec` | `quiz-service-contracts`, same id |
| Quiz `tail`, `convention`, `burn`, `windows` | stay in `quiz-green-dashboard-01` |
| FastAPI bonus | stays optional in Green Dashboard, now with a 200 ms bucket boundary |

## Implementation report

### 1. Final lesson organization and consolidation decisions

- **Green Dashboard is now about measurement.** It covers what a latency number measures, the tail, aggregation, open-loop measurement, histograms, timing every outcome and evidence. Error budgets and queue tracing are prerequisites it applies, not topics it teaches. Prerequisites: The Burning Ledger and Follow the Freight. Measured Reactions (lesson 53, not ready) was dropped.
- **The Burning Ledger builds on Fail Closed or Degrade Gracefully?** (lesson 2), whose section 7 now points to it instead of to the old Green Dashboard title.
- **Follow the Freight builds on Following the Signal and ContextVars.**
- **The two extensions are section 9 of their lessons**, before a renumbered "10. Debrief", with one new objective each.
- **Atlas routes are unchanged.** They are owner-reviewed candidates, and adding the new lessons as required stops would change what the Signals in the Dark and Reliability Engineer's Trail seals require. Green Dashboard stays on its three routes. Whether to add the new lessons is a decision for you.

### 2. Technical corrections

Every claim in the problems list above is corrected in the lesson text. Each correction comes with a runnable example that was executed (section 8), so none rests on prose alone.

### 3. Percentile and scheduled-arrival contracts

The challenge already enforced these. The lesson and challenge instructions now state them:

- **Percentiles:**
  - inclusive linear interpolation: rank = (n − 1) × q, interpolated between floor and ceil;
  - any sequence is accepted and is not modified;
  - ValueError for an empty input or a negative value;
  - a single value is every percentile;
  - `over_threshold_pct` counts values strictly over the threshold;
  - all values are in milliseconds.
- **Scheduled arrivals:**
  - one worker, first come first served;
  - request i is due at i × interval_ms, and nothing is dropped;
  - start(i) = max(due(i), finish(i − 1)), finish(i) = start(i) + service(i), latency = finish − due;
  - an empty input gives an empty list.
- **Taught but not graded:**
  - overload, where offered load exceeds achieved throughput;
  - what real generators do with requests they cannot send;
  - that p99 of 100 samples is decided by the two slowest.

### 4. Burn-rate and alert-policy decisions

- **Definitions:**
  - the availability SLI excludes health checks and scrapes, counts 5xx and 429 as bad and 404 as good;
  - the latency SLI judges only answered requests.
- **Budget and burn:**
  - burn rate = bad fraction / (1 − objective), validated, and 0.0 with no traffic;
  - hours left = unspent fraction × window hours / burn rate, with its assumptions stated;
  - rolling and calendar windows are compared.
- **Thresholds come from policy:**
  - page at 2% of a 30-day budget in an hour, which is 14.4;
  - ticket at 5% in six hours, which is 6;
  - a 28-day period gives 13.44.
- **Two windows, both at or above the threshold:**
  - a 60-minute and a 5-minute window;
  - a mild spike (about 4x over the hour) doesn't page;
  - a five-minute outage (about 83x) does;
  - after the page clears, the six-hour ticket policy still fires.
- **Silence, sparse traffic and the boundary:**
  - no data is its own outcome;
  - a window with fewer than 100 requests is not burning;
  - equality is checked with a floating-point tolerance, taught with the 144-in-10,000 case.
- **Green Dashboard's own `should_page` is unchanged** (plain `>=`, as graded). Its boundary tests use values that are exact in binary, and the lab text says so and points to The Burning Ledger.

### 5. Trace propagation and privacy improvements

- **Context in the message:**
  - the teaching recorder is called an in-memory model;
  - every message goes through JSON bytes;
  - the lesson says what only an integration test with the real broker can prove.
- **traceparent:**
  - version 00, lowercase hex, version ff and all-zero ids are invalid;
  - later versions may append fields after a dash;
  - the sampled flag is kept;
  - missing or malformed context starts a new trace and never rejects the message;
  - tracestate is passed through.
- **Parents come from the message only.** There is no ambient fallback, and context is reset in finally. Two tests fail if either rule is removed.
- **Batches:**
  - a batch span has no parent and one link per message, each with the trace id and span id;
  - tests check identities, not counts;
  - redelivery makes a second span in the same trace;
  - deduplication uses the message id.
- **Privacy:**
  - an approved-attribute export with flat values only;
  - exception type, not message; URL path, not query;
  - no personal data in baggage;
  - span attributes vs metric-label cardinality;
  - incoming context is not authorization, and forced sampling is limited.

### 6. Deterministic instrumentation tests

- **Timing Every Outcome:**
  - an injected FakeClock and recorder;
  - outcomes ok, rejected (a returned business failure), error, timeout and cancelled;
  - cancellation driven by an `asyncio.Event`, not a sleep; cancellation before entry records nothing;
  - a broken recorder never changes the result;
  - a bounded buffer counts what it drops.
  - The elapsed-versus-CPU test is labelled as a demonstration on the real clocks.
- **The Mock That Lied:**
  - the plain-mock negative control passes the broken refactor, and autospec fails it with TypeError;
  - `assert_awaited_once_with`, and `self` recorded with `patch.object`;
  - spec vs spec_set, and `__init__` attributes invisible to a class spec;
  - types and meaning are unchecked;
  - the patch location is shown.
  - These tests run under `-W error`.

### 7. Simulation and quiz changes

- **`sim-green-dashboard-01`** (same id, 5 steps) is now an evidence-led investigation:
  1. the status page;
  2. the distribution (a latency breach);
  3. an open-loop replay;
  4. the error budget (an availability burn, a separate SLI);
  5. what is missing (a trace ending at the queue, load-balancer timeouts missing from the app's metrics), with hypotheses kept apart.
- **`quiz-green-dashboard-01`** (80%) goes from 6 to 7 questions. It keeps `tail`, `convention`, `burn` and `windows`, and adds `aggregate`, `omission` and `evidence`. The `windows` explanation now says a severe spike can still page.
- **`sim-error-budgets` and `quiz-error-budgets`:** 5 steps and 6 questions (eligible, budget-left, threshold, short-window, spike, silence), 75%.
- **`sim-queue-tracing` and `quiz-queue-tracing`:** 5 steps and 6 questions (trace, boundary, malformed, links, dedupe, export), 75%.
- **`quiz-service-contracts`** gains `autospec` and has 7 questions. **`quiz-configured-callables-and-errors`** gains `timing-outcome` and has 7 questions.

### 8. Challenge and runner compatibility

- **`challenge-green-dashboard` is unchanged:**
  - starter, tests, points, visibility and reference are all as before;
  - its frontend file and the contract entry are untouched.
- **New `services/runner/tests/test_green_dashboard_controls.py`:**
  - 10 flawed solutions, each one edit away from the reference, and each must be rejected by the test that targets its flaw. The flaws: service time only (closed loop), exclusive percentiles, nearest-rank, `>=` over the threshold, sorting the input in place, accepting negatives, OR paging, a strict threshold, no zero-traffic guard, and not dividing by the budget.
  - The reference's open-loop latencies are compared with an event-driven queue simulation (a heap of arrival and completion events) on 200 random cases. That simulation shares no formula with the recurrence.
  - Percentile invariants are checked on 200 random inputs.
- **`challenge-error-budgets`:**
  - 8 tests (7 public, 1 hidden) worth 100 points;
  - its hidden randomized oracle uses prefix sums and exact fractions;
  - the reference passes 8/8, the starter fails 8/8, and 10 flawed variants are all caught.
- **`challenge-queue-tracing`:**
  - 10 tests (9 public, 1 hidden) worth 100 points;
  - the reference passes 10/10, the starter fails 10/10, and 10 flawed variants are all caught.
- **Both new challenges** are standard library only and Python 3.12, with the runner's default limits. They are registered in `challenges/__init__.py`, and `contract/challenges.json` was regenerated.

### 9. Tests executed and results

See the PR description for the final run. All lesson examples were executed with the runner's Python 3.12.16 and pytest 9.2.0:

- The Burning Ledger: 15 tests;
- Follow the Freight: 8, plus two mutation checks;
- Green Dashboard: 15;
- Timing Every Outcome: 6;
- The Mock That Lied: 7, under `-W error`.

### 10. Revised instructional durations

| Lesson | Before | After |
|---|---|---|
| The Green Dashboard Incident | 40 | 50 |
| The Burning Ledger | — | 30 |
| Follow the Freight | — | 35 |
| Configured Callables (with Timing Every Outcome) | 25 | 37 |
| Service Contracts (with The Mock That Lied) | 35 | 47 |

### 11. Registry and progress compatibility

- **Kept unchanged:**
  - every existing lesson, simulation, quiz and challenge id;
  - every challenge test id;
  - Green Dashboard's lab, Q-LO-001 lab run, seals and three route stops.
- **Completion credit:**
  - Green Dashboard's completion rule is unchanged, so earlier completions still count;
  - saved quiz attempts keep their scores; only the moved `trace` and `autospec` items now count for their new lessons in the Passport.
- **Passport:**
  - the moved quiz keys keep their concepts;
  - the derived competency levels (introduced, applied, demonstrated) were recomputed from the concept map, following `definitions.test.ts`.
- **Bounties:** catalog version 11. There are new bounties for both lessons. Green Dashboard's three bounties now require The Burning Ledger and Follow the Freight.
- **Atlas:**
  - The Last Outpost goes from 5 to 7 missions;
  - the territory SVG was regenerated;
  - the directory shows 72 destinations;
  - the new missions have pending art entries.

### 12. Remaining limitations

- **The hidden randomized test reuses the open-loop recurrence.** Its oracle repeats the reference's formula, which the brief asks to avoid. Changing it would change grading. Instead, the runner suite now checks the reference against an event-driven simulation, which protects the oracle by transitivity.
- **Green Dashboard's `should_page` compares with plain `>=`.** That is graded behavior. The boundary tests avoid the floating-point edge, and the lesson explains it.
- **Mission art** for `error-budgets` and `queue-tracing` is pending, and needs a new art ticket.
- **Atlas route membership** for the two new lessons is your decision (section 1).
- **Visual checks:**
  - clipped code and faint text in print were not re-checked, because Docker was not running;
  - the new diagrams are checked by the presentation tests, but their screenshots are not.
