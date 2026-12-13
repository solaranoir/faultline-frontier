# 7.4 lab workspace (#87)

The interactive lab workspace for registered labs, built on the 7.3 Systems Lab shell (`ActivityShell`, #98). It replaces `LabPlayer` with `LabWorkspace` (`src/components/labs/`). The run logic moved unchanged into `use-lab-run.ts`, so every lab keeps its trace hash, its saved runs and its separate lab status.

## What each task became

| Task | Where | What |
|---|---|---|
| P4-04-01 Systems Lab shell | `LabWorkspace.tsx` | The lab sits in the 7.3 `ActivityShell` ("Systems Lab / Experimental"), under the mission header and activity tabs it inherits. The shell now clips with `overflow: clip`, which looks the same as `hidden` but lets the run bar stick. |
| P4-04-02 Mode navigation | `lab-modes.ts` | Guided (the lesson's existing simulation route), Experimental (registered labs only) and Incident Drill (The Silent Outpost's lab only). Tabs appear only when a lesson has more than one mode, so there's never an empty mode. |
| P4-04-03 Responsive layout | `LabWorkspace.tsx` | 1280px and up: main area plus a 20rem controls rail. 1024–1279px: two compact columns. Below 1024px: stacked. Width stays the site shell's 1152px, as decided in issue 235. |
| P4-04-04 Topology renderer | `TopologyView.tsx`, `src/engine/topology.ts` | The model's topology drawn with the 7.3 `Schematic`. A part with an active fault gets "FAULT: …" on its label, and a faulted path is drawn as a failure edge (dashed, labelled "(fault)"). |
| P4-04-05 Accessible topology | `TopologyView.tsx` | "System state as text": every part with its own metrics, every path with its label, and any active fault, in words. |
| P4-04-06 Control schema renderer | `ControlPanel.tsx` | Native range and select controls from the model's declaration, each with label, units, bounds and step. A disabled control says why. |
| P4-04-07 Pending/applied config | `ControlPanel.tsx`, `use-lab-run.ts` | A pending value is marked and says what the run is using. **Restart-only** controls say "Applies on restart"; "Apply changes now" sends only live changes. Planned faults are pending in the same way until a restart. |
| P4-04-08 Execution controls | `ExecutionBar` | Run/Resume/Pause, Step 1 event (one engine `step`), Step 1 s, Skip to end, Cancel run, Restart and speed. Each is one engine command, enabled only in the states the engine accepts it in. The bar sticks to the top of the screen with the clock. |
| P4-04-09 Lifecycle states | `LabWorkspace.tsx` | Preparing, ready ("nothing has run yet"), running, paused, finished, cancelled (not saved), budget-exhausted (which budget, and that readings cover only what ran), error, and the watchdog's external stop. |
| P4-04-10 Theme integration | everywhere | Semantic `ff-*` tokens only, checked by `no-raw-colors.test.ts`. axe passes in both themes. |
| P4-04-11 Mobile section navigation | `SectionNav` | Below 768px, links to Run, Topology, Readings, Controls, Faults, Goals and Report. Every control works at 320px. |
| P4-04-12 Report shell | `LabReport.tsx` | Shown only when a run ends, built from its record and final snapshot: how it ended, the simulated time, events and seed, planned faults, every change and injection with its time, final readings and goals. It never shows a stock success message. Observations come with #104 and assertions with #105. |

**Fault controls** (`FaultPanel.tsx`, `lab-faults.ts`): a fault type the model declares, its target, its parameters and its window. A fault can be planned for the next restart (scheduled) or injected now (runtime), as its type allows. "Inject now" pauses, injects at that instant and resumes, because the engine rejects a start in the past. Each fault's phase (planned, scheduled, active, resolved) comes from the run's record and clock. **Concealed** scenario faults never appear.

## Contract additions (need your approval: see the question ticket)

- **`SimulationModel.topology`** (`src/engine/topology.ts`): nodes (schematic kind, position, optional fault target, the metric ids that describe it) and edges (label, normal or retry, optional target), with a prose description. It's presentation only: a run never reads it, and a test checks that the trace hash is the same with or without it. `validateTopology` checks it against the model and the 30-node budget (`LAB_LIMITS.maxNodes`). Declared so far for the five existing labs and Phantom POST.
- **`ControlSpec.applies`**: `"live"` (default) or `"restart"`. The engine rejects a mid-run change to a restart-only control (`SimulationRun.setControls`), so the UI isn't the only guard. No current control uses it, so no lab changes.

## Left for other tickets

- **Read-only historical inspection** (acceptance: "Inspection mode cannot change live state"): it needs #104's timeline cursor, so it lands with #104.
- **Topologies for the other five pilot models** (half-open stampede, posse, retry stampede, poisoned dispatch, Silent Outpost) and the pilots' lab definitions: content, #90. Until a pilot has a lab, the fault panel is exercised by a test-only Phantom POST lab.
- **Visual baselines** for the lab (`lab-*`): #107. The existing baselines need no change, since `overflow: clip` renders the same as `hidden`.

## Tests

- `src/engine/topology.test.ts`: every declared topology is valid; each problem is reported; topology never changes a run; restart-only controls are accepted at the start, rejected mid-run by the engine, and don't block live changes.
- `src/components/labs/workspace.test.tsx`: modes; native labelled controls with bounds and disabled reasons; pending vs applied; restart notes; topology and its text alternative; Step 1 event; cancel (final, not saved, then restart); one live region; the report from the record; concealed faults hidden; a planned fault going from planned to scheduled to active on the topology; Inject now recorded at its boundary and shown in the report.
- `src/components/labs/LabWorkspace.test.tsx`: the earlier `LabPlayer` tests, unchanged apart from the name.
- `e2e/lab-workspace.spec.ts`: no page overflow at 320, 768, 1024, 1280 and 1440px in both themes; the rail beside the main area from 1024px and stacked below; section links only under 768px; the run controls stay on screen after scrolling; the section links reach each section on a phone.
- The existing `failure-range.spec.ts` journeys and axe on every lab before, during and after a run (`accessibility.spec.ts`).
