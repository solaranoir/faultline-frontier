# poisoned-dispatch | The Forge
Candidate lesson slug: `poison-messages-and-shedding` (present in historical audit; verify current registry and prose).
Learning question: Poison message resilience.
Controls: worker count, retry budget, malformed frequency, quarantine.
Experiment: Malformed message blocks naive worker vs bounded retry and quarantine.
Assertions: Valid messages reach terminal success within horizon under adequate capacity; poison attempts bounded.
Model notes: Track ack, retry, quarantine and pending messages; no silent loss.
Authoring deliverables: versioned definition, registered model, explicit initial state, event table, fault scope and mutability, metric units/denominators, baseline and modified configurations, deterministic golden trace, counterexample and passing fixture, horizon/budget tests, accessible topology and observation explanations. Verify technical accuracy with model reviewer. Use existing lesson artwork. No completion coupling. Numeric defaults and exact SLOs require model review before release.
