# 7.4 pilot labs (#90)

Six pilot labs, one per territory (the first five in PR #319, the Silent Outpost after), each on a model from #103. The build order follows the gates: **Phantom POST first** (the vertical slice), then the half-open stampede, then posse, retry stampede and poisoned dispatch, then the Silent Outpost.

Each model's assumptions, events and metrics are in `phase4-models.md`. This file covers what the lab adds on top: its starting controls, its checks, its scenarios and their golden results.

## What every pilot has

- **A versioned definition** in `src/content/labs/<pilot>.ts`. Bump `version` when a change alters the pilot's runs (decision 7 in #315).
- **Scenarios** (`LabSchema.scenarios`, new here): a **baseline**, a **failure** and a **mitigation**. Each is the lab's controls with overrides, plus a fault plan. Learners load them from the Scenarios panel, which restarts the run.
- **A starting point that misses a goal**, like every lab. The half-open stampede and retry stampede start with their outage already planned (`LabSchema.initialFaults`, new here, empty by default); it's also what "Reset to the lab's settings" restores.
- **Golden fixtures** in `src/content/labs/__golden__/<pilot>.json`: for each scenario, the trace hash, event count, final readings and every check's outcome. `src/content/labs/pilots.test.ts` pins them and checks:
  - the failure scenario fails at least one check, and the mitigation passes every check;
  - the baseline fails none;
  - a run cut short never passes a liveness check;
  - the lab names only its model's controls, fault types, targets and metrics;
  - every check states its assumptions, and every metric has a unit.

  Regenerate only for an intended change, with your approval: `UPDATE_GOLDEN_TRACE=1 npx vitest run src/content/labs/pilots.test.ts`.
- **Reviewed models.** Phantom POST's model was approved with #309, and the other four on 2026-12-13 (parts 2 and 3 of `phase4-models.md`). The lab-level numbers (seeds, horizons, fault windows, thresholds) still need your sign-off before release, as the kit asks.
- **No completion coupling.** Lab results never complete a lesson. Like the five existing labs, a pilot gets a Marshal lab bounty and its goals are mapped in the concept map.

## Phantom POST (`phantom-post@1`, lesson `duplicate-writes`)

**Starting point:** no protection, 2 retries, an 800 ms client timeout, 120 ms commits, and one answer in five lost. Seed 7, 30 s.

**Checks:**

| Check | Kind | Rule | Why |
|---|---|---|---|
| At most one committed row per logical operation | safety | duplicate rows ≤ 0 | The kit's first assertion. |
| A retry is never told about a different row | safety | answers naming a different row ≤ 0 | The kit's "a protected retry returns the original outcome". |
| At least 10 observations are confirmed within 30 s | liveness | confirmed ≥ 10 by 30 s | Protection must not stop progress. 15 operations start in 30 s. |

**Scenarios and golden results:**

| Scenario | Role | Setup | Rows duplicated | Original returned | Wrong answers | Checks |
|---|---|---|---|---|---|---|
| Healthy network | baseline | no protection, no loss | 0 | 0 | 0 | all pass |
| Lose the first answer, unprotected | failure | no protection; every answer lost for the first 0.5 s | 1 | 0 | 1 | both safety checks fail |
| Lose the first answer, unique key | mitigation | unique key; the same lost answer | 0 | 1 | 0 | all pass |

Each run starts 16 operations and confirms 15; the 16th starts at 30 s, as the run ends.

**Model review:** the model's assumptions were approved with #309. The lab's numbers (the starting controls, the 10-in-30 s liveness bound, the 0.5 s loss window) need your sign-off before release, as the kit asks.

## Half-open stampede (`half-open-stampede@1`, lesson `recovery-stampede`)

**Starting point:** the model's defaults (50 callers/s, 1% stray failures, 5 failures to open, 2 s cooldown, naive half-open, probe limit 1, 5 successes to close). Seed 21, 40 s. A 7 s outage from 5 s in every failure and mitigation scenario.

**Checks:** never more than 1 probe in flight (safety); closes only after the configured successes (safety, `closedEarly` ≤ 0); recovery never knocks the dependency over (safety, crashes ≤ 0); the run ends with the breaker closed (end of run). A liveness "closes again" check doesn't fit: a healthy run never opens the breaker, so it would fail the baseline.

| Scenario | Role | Closes | Crashes | Most probes at once | Ends | Checks |
|---|---|---|---|---|---|---|
| Healthy dependency | baseline | 0 | 0 | 0 | closed | all pass |
| Outage, naive half-open | failure | 0 | 14 | 3 | open | probes, crashes, end state fail |
| Outage, close after one success | failure | 12 | 12 | 1 | half-open | crashes, end state fail |
| Outage, one probe at a time | mitigation | 1 | 0 | 1 | closed | all pass |

## Posse stays together (`posse-stays-together@1`, lesson `taskgroup`)

**Starting point:** the model's defaults (independent tasks, 6 s of work in 0.5 s steps, rider 1 fails at 1.5 s, 0.3 s cleanup). Seed 3, 20 s. No faults: the failure is part of the model.

**Checks:** no rider active when the scope exits, which also means every cleanup finished (safety); no orphan work (safety); the parent leaves within 20 s (liveness).

| Scenario | Role | Exit | Active at exit | Orphan work | Cleanups finished | Checks |
|---|---|---|---|---|---|---|
| Nobody fails (failure at 9.5 s) | baseline | 6.0 s | 0 | 0 ms | 0 | all pass |
| Independent tasks | failure | 1.5 s | 3 | 13.5 s | 0 | both safety checks fail |
| Structured scope (TaskGroup) | mitigation | 1.8 s | 0 | 0 ms | 3 | all pass |

## Retry stampede (`retry-stampede@1`, lesson `retries-and-shutdown`)

**Starting point:** the model's defaults (immediate retries, limit 3, 80 requests/s, 10 workers, 100 ms service, queue 50, 1 s timeout). Seed 9, 20 s. A brownout (+400 ms from 3 s for 2 s) then a 1 s outage at 5 s.

**Checks:** no request makes more than 4 attempts (safety; always holds, by design, and kept as evidence); the busiest 100 ms sees at most 60 attempts (end of run).

| Scenario | Role | Peak (attempts/100 ms) | Peak at | Gave up | Checks |
|---|---|---|---|---|---|
| Healthy service | baseline | 8 | 0 s | 0 | all pass |
| Brownout, retry at once | failure | 87 | 5.0 s | 211 | peak fails |
| Brownout, backoff with jitter | mitigation | 49 | 5.2 s | 97 | all pass |

**For model review:** plain exponential backoff *without* jitter does better than full jitter on this seed (peak 35 at 6.5 s, 57 gave up). Full jitter draws some delays near zero, so a few retries land early. I left "no jitter" out of the failure scenarios rather than claim it's worse, and the experiments invite learners to compare.

## Poisoned dispatch (`poisoned-dispatch@1`, lesson `poison-messages-and-shedding`)

**Starting point:** the model's defaults (retry until it works, budget 3, 4 partitions, 2% malformed, 20 messages/s, 50 ms each). Seed 9, 30 s. The store is down from 10 s to 13 s in the outage scenarios.

**Checks:** no bad message attempted more than 4 times (safety); no good message quarantined (safety); at the end nothing has waited over 1 s (end of run).

| Scenario | Role | Blocked partitions | Good messages waiting | Most attempts on a bad one | Good ones quarantined | Checks |
|---|---|---|---|---|---|---|
| No bad messages | baseline | 0 | 1 | 0 | 0 | all pass |
| Retry until it works | failure | 4 | 457 | 256 | 0 | attempts, flow fail |
| Retry a few times, store outage | failure | 0 | 1 | 4 | 33 | quarantine fails |
| Quarantine bad messages at once | mitigation | 0 | 1 | 1 | 0 | all pass |
| The same, store outage | mitigation | 0 | 1 | 1 | 0 | all pass (10 redelivered) |

## The Silent Outpost (`silent-outpost@1`, lesson `green-dashboard`): the Incident Drill

**Starting point:** the incident as it reaches you: 50 requests/s, the dashboard view, no fix, and the hidden cause planned (3% of ledger calls take 800 ms longer, for the whole run). Seed 4, 60 s. Its model was approved on 2026-12-13 (#318).

**Checks** (both end of run): p99 over the last 10 s at most 300 ms; and since the fix, 99% good with p99 at most 300 ms. With no fix there's nothing to judge, so the second is inconclusive, never passed.

| Scenario | Role | Mean | p99 | Long burn rate | Since the fix | Checks |
|---|---|---|---|---|---|---|
| A quiet day | baseline | 50 ms | 58 ms | 0× | no fix | p99 passes; objectives inconclusive |
| The incident | failure | 75 ms | 853 ms | 2.76× | no fix | p99 fails |
| More API workers | failure | 75 ms | 853 ms | 2.76× | p99 851 ms, 96.9% good | both fail |
| Fallback on ledger | mitigation | 53 ms | 138 ms | 0× | p99 137 ms, 100% good (96 degraded) | both pass |

**The reveal.** The cause is a concealed fault (`FaultTypeSpec.concealed`). Until the learner presses "Reveal the cause":
- it's absent from the fault picker (since #103), the fault table, the system drawing's fault badges, the run report and the record comparison;
- the mitigation scenario is hidden, since its label names the culprit.

The "The cause" panel then names it, with its numbers and window, and the fix scenario appears. A downloaded record still contains the cause, as the kit allows. The event log shows the engine's unnamed fault-start event at 0 ms; it names neither the fault nor the target.

**Judging cost.** Silent Outpost readings compute percentiles, which is slow to do after each of a run's 15,000 events (about 3 s). When a lab's checks are all end-of-run checks, the judge now reads the metrics once at the end instead; a test shows the verdicts are identical.

**Bounty:** Tail Tracker, Marshal rank, the lesson's prerequisites. Catalog version 5; the golden 30-day schedule changes on 16 of 30 days.

## Decisions (#318)

All approved as built by the owner on 2026-12-13:
1. **Scenarios and `initialFaults`** in the lab schema, with the Scenarios panel.
2. **Five lab bounties**, all Marshal rank with each lesson's existing prerequisites: Phantom Buster, Probe Marshal, Posse Keeper, Stampede Spreader, Quarantine Officer. They bump the bounty catalog to version 4, which changes 23 of the 30 days in the golden schedule (as versions 2 and 3 did).
3. **The registry baseline** records the five new lab ids; nothing else in it changes.
4. **Each pilot's numbers** above, signed off (recorded in PR #319).
5. **The jitter finding** stays as something to explore; the model is unchanged.
6. **The Silent Outpost:** its model is approved (part 4 of `phase4-models.md`). It follows in its own PR with a "Reveal the cause" step that hides the concealed fault everywhere in the learner view until it's used.
