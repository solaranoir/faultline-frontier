# posse-stays-together | Deadlock Canyon
Candidate lesson slug: `taskgroup` (present in historical audit; verify current registry and prose).
Learning question: Structured concurrency.
Controls: task duration, failure timing, cancellation policy.
Experiment: Independent tasks vs structured scope; one child fails.
Assertions: No active child after scope exits; cancellation cleanup finishes.
Model notes: Model cooperative cancellation and exception propagation, not real Python execution.
Authoring deliverables: versioned definition, registered model, explicit initial state, event table, fault scope and mutability, metric units/denominators, baseline and modified configurations, deterministic golden trace, counterexample and passing fixture, horizon/budget tests, accessible topology and observation explanations. Verify technical accuracy with model reviewer. Use existing lesson artwork. No completion coupling. Numeric defaults and exact SLOs require model review before release.
