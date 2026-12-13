# 7.4 assertions, comparison and records (#105)

Experimental assertions, run comparison, and versioned lab records with export and import by re-execution. Engine code is in `src/engine/records/`, and the UI is `RecordsPanel.tsx` plus the run report.

**Nothing here touches completion.** Assertions are reported only. `labRuns` and lesson progress are unchanged.

## Assertions (P4-07-01 to -03)

A lab declares assertions in its data (`LabSchema.assertions`, a discriminated union). Each one names a metric, a comparison and a threshold, plus the assumptions the report shows beside its result:

| Kind | Holds when | Failed | Passed | Inconclusive |
|---|---|---|---|---|
| **safety** | after every event | the first event that breaks it: **the counterexample**, cited with its cause | completed, and the metric was observed | the run stopped early with no violation, or the metric never had a value |
| **liveness** (`withinMs`) | at some event by the deadline | the deadline was observed and it never held | the event it first held at, cited | the run stopped before the deadline |
| **performance** (`minEvents`) | at the end of a completed run | it ends outside the threshold | it ends inside it, citing the latest events that changed it | the run stopped early (budget included), had no data, or saw too few events |

`not-evaluated` covers a run where nothing happened. The workspace judges only finished runs, so a run in progress shows no verdict. A pass says "this run only": it isn't a proof.

**Evaluation is re-execution.** `execute()` replays the run's inputs and judges each assertion on the metrics after every event. It applies each command at its recorded boundary and stops the way the run stopped. Cancelled runs stop at the recorded ordinal; budget exhaustion and errors happen again by themselves. A test checks that, for every lab, re-execution gives back the live run's record, samples and metrics exactly, including mid-run changes.

## Records (P4-07-07 to -09)

`LabRecordSchema` (version 1) records:
- `schemaVersion`, `engineVersion` (`src/engine/version.ts`, 7.4.0), `lab` id and version (`LabSchema.version`, new, default 1), `model`, and `randomAlgorithm`;
- **`inputs`**: seed, horizon, starting settings, planned faults, ordered commands with ordinals, and how the run ended (status and ordinal);
- **`results`**: status, events, trace hash, final readings, samples, and assertion results.

Every result is derived from the inputs.

**Import order:**
1. Size, before reading: the page checks `File.size` and never reads a file over 10 MB.
2. JSON.
3. Depth (12), list length (20,000) and fields per object (200).
4. The strict schema: unknown fields are rejected.
5. Format version, engine version, lab id and version, random algorithm, registered model, and model match. Anything different is **rejected with the reason, never converted**.
6. Command order, and a finished run.
7. **Re-execute** and compare. The page shows the re-executed results. Where the file's own results disagree (status, events, trace, readings, samples, or any assertion verdict), they're listed and ignored.

Each rejection has its own message, and a test checks each one.

## Comparison (P4-07-04 to -06)

Keep this run as the baseline, or import one, then run again. At most two records are kept (the baseline and this run, `LAB_LIMITS.maxComparisonRecords`), for the session only.

- **Not comparable:** different models or engine versions. Nothing else is shown.
- **Warnings:**
  - a different lab or lab version;
  - a **different seed** ("a difference may be chance rather than the change you made");
  - a different horizon;
  - a run that didn't finish.
- **Settings diff:** starting settings, faults added and removed, and the number of mid-run changes.
- **Metric deltas:** in the model's own units and windows, with percentage-point changes for `%` metrics. A relative change is **unavailable** when the baseline is 0 or either side has no data.
- The panel says a difference shows *what* changed between the two runs, not *why*.

## Needs your decision

1. **`LabSchema.version`** (new, default 1) and **`ENGINE_VERSION`** (7.4.0): records name them, and a mismatch is rejected. A content change that changes runs should bump the lab's version, and an engine change that changes traces should bump the engine version. The golden trace test already catches the latter.
2. **Assertions are judged after every event**, which means measuring after every event. That's cheap on the pilot models, but about 1 s on Cache Creek (#104's measurements). The existing labs declare no assertions; the pilots' assertions are content (#90).

## Tests

- `src/engine/records/records.test.ts`:
  - re-execution equals the live run for all five labs; cancelled runs; commands after the end are refused;
  - **a fixture for every outcome**: safety failed with its counterexample, safety passed, liveness passed and failed, performance passed or failed and inconclusive, early stop → inconclusive, **budget exhaustion → inconclusive**, nothing run → not-evaluated;
  - **export → import round trip** with identical results;
  - inputs kept apart from results;
  - **a tampered verdict and trace are ignored** in favour of re-execution;
  - rejections: oversized, nested, long lists, not JSON, not a record, unknown fields, format version, engine version, other lab, lab version, unregistered model, random algorithm, commands out of order, an unreplayable setting, an unfinished run;
  - comparison: settings diff and deltas, a zero baseline giving no relative change, no data giving no change, a different seed, an unfinished run, and different models and engines.
- `src/components/labs/records-ui.test.tsx`:
  - assertion outcomes with evidence and assumptions in the report;
  - download and re-import matching;
  - a tampered verdict listed;
  - a file over the limit rejected **without being read**;
  - invalid JSON;
  - keep a baseline, change protection, rerun and compare.
