# Integration contracts
| Boundary | Input | Output / guarantee |
|---|---|---|
| Lab registry | lesson slug | optional validated definition; missing lab leaves guided player intact |
| Model registry | model ID + version | typed initial state and event reducer; reject unknown version |
| Scheduler | event draft | deterministic ID and stable sequence |
| Worker controller | run ID, command ID, typed command | acknowledgement with event ordinal, snapshot or explicit error |
| Fault policy | target, activation time, duration, parameters | activation/resolution events; scoped effects; overlapping policy documented per model |
| Topology | nodes, edges, selected snapshot | labels and accessible textual state |
| Telemetry | events, model state | metric samples with units, trace IDs, correlation/causation, state history |
| Replay | record and cursor | historical snapshot; no live mutation |
| Assertions | typed registered predicate and evidence | passed/failed/inconclusive/not-evaluated; evidence event IDs |
| Comparison | two compatible records | config diff, metric delta, comparability warnings |
| Report | terminal record | termination, observations, assertion evidence, export |
| Learning adapter | existing activity state | unchanged completion; lab status separate |

Commands: initialize, run, pause, step, reset, inject, inspect, cancel, export. Worker messages include run generation and command ID. Reject stale, malformed and illegal commands; acknowledge exactly once. Validate control type, bounds, target, allowed mode and mutability at engine boundary, not just UI. Runtime faults become ordered events. Unknown fields rejected at import; no eval or dynamic module loading from data. UI must distinguish pending config from applied config. Model-specific discriminated schemas are required before production; starter generic payload is only a transport scaffold.
