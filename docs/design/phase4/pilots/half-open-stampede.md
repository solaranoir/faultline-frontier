# half-open-stampede | Breaker Ridge
Candidate lesson slug: `recovery-stampede` (present in historical audit; verify current registry and prose).
Learning question: Circuit breaker recovery.
Controls: failure probability, threshold, cooldown, probe limit.
Experiment: Unprotected or naive recovery vs bounded half-open probes.
Assertions: Concurrent probes never exceed limit; failed probe reopens; successful recovery closes only after configured successes.
Model notes: Track in-flight probes, breaker state, rejections; distinguish fast rejection from success.
Authoring deliverables: versioned definition, registered model, explicit initial state, event table, fault scope and mutability, metric units/denominators, baseline and modified configurations, deterministic golden trace, counterexample and passing fixture, horizon/budget tests, accessible topology and observation explanations. Verify technical accuracy with model reviewer. Use existing lesson artwork. No completion coupling. Numeric defaults and exact SLOs require model review before release.
