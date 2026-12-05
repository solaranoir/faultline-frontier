# phantom-post | Phantom Flats
Candidate lesson slug: `duplicate-writes` (present in historical audit; verify current registry and prose).
Learning question: Lost response after commit.
Controls: response loss, retry budget, idempotency.
Experiment: Commit then lose first response; retry same logical key with protection off/on.
Assertions: At most one committed record per logical operation; protected retry returns original outcome.
Model notes: Model atomic uniqueness and response loss separately; no claim of exactly-once delivery.
Authoring deliverables: versioned definition, registered model, explicit initial state, event table, fault scope and mutability, metric units/denominators, baseline and modified configurations, deterministic golden trace, counterexample and passing fixture, horizon/budget tests, accessible topology and observation explanations. Verify technical accuracy with model reviewer. Use existing lesson artwork. No completion coupling. Numeric defaults and exact SLOs require model review before release.
