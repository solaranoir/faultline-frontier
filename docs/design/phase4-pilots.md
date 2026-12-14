# 7.4 pilot labs (#90)

Six pilot labs, one per territory, each on a model from #103. The build order follows the gates: **Phantom POST first** (the vertical slice), then the half-open stampede, then posse, retry stampede and poisoned dispatch, then the Silent Outpost.

Each model's assumptions, events and metrics are in `phase4-models.md`. This file covers what the lab adds on top: its starting controls, its checks, its scenarios and their golden results.

## What every pilot has

- **A versioned definition** in `src/content/labs/<pilot>.ts`. Bump `version` when a change alters the pilot's runs (decision 7 in #315).
- **Scenarios** (`LabSchema.scenarios`, new here): a **baseline**, a **failure** and a **mitigation**. Each is the lab's controls with overrides, plus a fault plan. Learners load them from the Scenarios panel, which restarts the run.
- **Golden fixtures** in `src/content/labs/__golden__/<pilot>.json`: for each scenario, the trace hash, event count, final readings and every check's outcome. `src/content/labs/pilots.test.ts` pins them and checks:
  - the failure scenario fails at least one check, and the mitigation passes every check;
  - the baseline fails none;
  - a run cut short never passes a liveness check;
  - the lab names only its model's controls, fault types, targets and metrics;
  - every check states its assumptions, and every metric has a unit.

  Regenerate only for an intended change, with your approval: `UPDATE_GOLDEN_TRACE=1 npx vitest run src/content/labs/pilots.test.ts`.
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

## Needs your decision

Raised in a `phase-7` + `question` ticket, each with a working default:

1. **Scenarios in the lab schema** and a Scenarios panel above the controls, instead of fixtures only tests can see.
2. **Phantom POST's bounty:** Marshal rank, "Phantom Buster", no prerequisites. Adding it bumps the bounty catalog to version 4, which changes 21 of the 30 days in the golden schedule (as versions 2 and 3 did).
3. **The registry baseline** now records `duplicate-writes` → lab `phantom-post`. That's the only line that changes.
4. **The pilot's numbers** above.
