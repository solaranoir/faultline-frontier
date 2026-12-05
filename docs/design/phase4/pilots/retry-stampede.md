# retry-stampede | Signal Basin
Candidate lesson slug: `retries-and-shutdown` (present in historical audit; verify current registry and prose).
Learning question: Retry amplification.
Controls: retry limit, backoff, jitter, capacity.
Experiment: Immediate retries vs bounded exponential backoff with jitter under same workload.
Assertions: Attempts per logical request <= 1 + retry limit; compare peak load.
Model notes: Define fixed sampling windows, capacity queue and timeout semantics; no universal jitter guarantee.
Authoring deliverables: versioned definition, registered model, explicit initial state, event table, fault scope and mutability, metric units/denominators, baseline and modified configurations, deterministic golden trace, counterexample and passing fixture, horizon/budget tests, accessible topology and observation explanations. Verify technical accuracy with model reviewer. Use existing lesson artwork. No completion coupling. Numeric defaults and exact SLOs require model review before release.
