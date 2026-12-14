# 7.4 observability: event log, traces, history and inspection (#104)

Telemetry for the lab workspace (#87). Every number comes from the engine's events: the UI never makes up a chart value.

## Design

**Telemetry comes from replay.** A run is deterministic, so its inputs (model version, seed, settings, planned faults and the ordered commands with their event ordinals) rebuild any earlier moment exactly. The live run doesn't keep a log or history. When the workspace needs them, it **replays the inputs in a separate run**, so inspection can't read or change the live engine, by construction.

| Task | Where | What |
|---|---|---|
| P4-05-01 Event log | `SimulationRun` `captureLog` (`run.ts`) | Each processed event: ordinal, id, time, type, cause and trace. Off for live runs and on for replays. A test checks that the record, samples and trace hash are identical with it on or off, for every lab. |
| P4-05-02 Metric collector | `telemetry/evidence.ts` | Samples are unchanged. **Evidence:** replay, measure after each event, and keep the events after which a metric changed. A test checks that every metric that moved in every lab traces to the events that moved it, and that the last change gives the final value. |
| P4-05-03 Metric definitions | `MetricSpec.denominator`, `.outcome` | Every `%` metric says what it's out of (a test enforces this across all 12 models). Counts can say which outcome they are: succeeded, failed, rejected, timed out or in flight. The Overloaded Outpost and Phantom POST declare theirs. The workspace shows the denominator with the metric's description. |
| P4-05-04 Correlation traces | `run.ts` | `causeId` is the event whose handling scheduled this one (null for start-up, commands and engine bookkeeping), and `traceId` is the first event of the chain. Every event of one request shares a trace. A test checks that every cause precedes its effect, and that every chain's trace is its first event. |
| P4-05-05 State history | `telemetry/history.ts` `RunHistory` | `at(ordinal)` gives the run after that many events: time, metrics, samples, pending events, active faults and their phases, and the latest 50 log entries. It's indexed by ordinal, not time. |
| P4-05-06 Checkpoint strategy | `RunHistory` | **The initial state is the checkpoint, plus deterministic replay.** Moving forward continues the replay; moving back starts it again from the inputs. Measured below: a whole run replays in at most 29 ms, so no periodic snapshots of model state are kept. Snapshots would mean cloning every model's private state, which no model is written for. If labs grow past the budgets, periodic checkpoints can be added behind the same `at()` call. |
| P4-05-07 Timeline cursor | `TimelineCursor` (`HistoryPanel.tsx`) | A native slider over event ordinals, plus Back and Forward 1 event. It's disabled while the run plays ("Pause to inspect the run's history."). |
| P4-05-08 Read-only inspection | `use-history.ts`, `InspectionBanner` | Off live, a banner in the sticky run bar says which event and time are shown, and that the live run is unchanged, with **Return to live**. Topology, readings, charts, goals and the fault list show the replayed moment; faults injected after the cursor aren't listed. Fault injection and settings are disabled, each with a reason. Any run button returns to live first, then acts on the live run. |
| P4-05-09 Chart/table alternatives | `SampleTable` | "Readings over time as a table": the sparklines' samples with the same values and units. The topology's text alternative is #87's. |
| P4-05-10 Observation evidence | `telemetry/observations.ts`, `EventLog` | Tick events in the log, write what you see, and add it. An observation must cite at least one event from the log, at or before the moment observed. Observations go in the run report. They're kept for the session only and never judged. |

**Restraint:** the log appears only while paused or finished; it would otherwise replay every tick for no reader. Announcements still go through the lab's one polite live region. Nothing flashes, and no chart or text has grain.

## Measurements

Node, Apple M1, 2026-12-13, median of 5:

| Lab | Events | Whole-run replay | Evidence for every metric, whole run |
|---|---|---|---|
| Cache Creek | 7,948 | 29 ms | 1,143 ms |
| Overloaded Outpost | 7,215 | 17 ms | 33 ms |
| Checkpoint Paradox | 3,010 | 7 ms | 92 ms |
| Last Item | 395 | 1 ms | 1 ms |
| Expiring Lease | 361 | 1 ms | 2 ms |

Evidence measures after every event, and Cache Creek's windowed percentiles make that slow. So the workspace examines **only the 500 events before the cursor** (`EVIDENCE_WINDOW`) and replays the rest unmeasured. It says which events it examined ("between events 7449 and 7948"). Tests pass `window: Infinity` to cover whole runs.

## Tests

- `src/engine/telemetry/telemetry.test.ts`:
  - the log never changes a run;
  - causes and traces form proper chains;
  - **property test:** replay equals a direct run at random ordinals, forward and back (30 seeds × 6 ordinals, with an injected fault and a control change);
  - replay to the end equals the live run;
  - inspecting never changes the live run, which then finishes exactly like one never inspected;
  - the log window ends at the cursor;
  - metric evidence for every lab, injected-fault attribution and the evidence window;
  - observation checks.
- `src/engine/telemetry/metric-definitions.test.ts`: denominators on every `%` metric; units and descriptions on all.
- `src/components/labs/history.test.tsx`:
  - inspecting an earlier event leaves the live clock and the cursor's maximum unchanged, shows the log at the cursor, disables settings with a reason, steps back, and returns to live;
  - a run command from history returns to live, and the finished run's trace equals the core's;
  - the cursor is disabled while playing;
  - the log's columns;
  - observation errors, citing, and the observation in the report;
  - Find the events;
  - the samples table matches the sparklines.
- axe on every lab before, during and after a run, in both themes, and the #87 layout checks, all still pass.
