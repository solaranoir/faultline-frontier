# silent-outpost | The Last Outpost
Candidate lesson slug: `green-dashboard` (present in historical audit; verify current registry and prose).
Learning question: Incident diagnosis.
Controls: telemetry inspection, predefined mitigations.
Experiment: Hidden slow dependency causes tail latency; inspect traces then mitigate.
Assertions: Scenario-defined latency/error objectives met over full post-mitigation window.
Model notes: Do not expose hidden cause in learner view before reveal; export may reveal scenario; no grading change.
Authoring deliverables: versioned definition, registered model, explicit initial state, event table, fault scope and mutability, metric units/denominators, baseline and modified configurations, deterministic golden trace, counterexample and passing fixture, horizon/budget tests, accessible topology and observation explanations. Verify technical accuracy with model reviewer. Use existing lesson artwork. No completion coupling. Numeric defaults and exact SLOs require model review before release.
