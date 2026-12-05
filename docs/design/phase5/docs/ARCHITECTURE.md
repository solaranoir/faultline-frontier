# Frontier Curriculum Graph

Existing lesson/activity registry and Phase 4 lab registry are authoritative. Separate metadata references actual IDs, never duplicates lesson prose or completion. Concept definitions are editorial. Validate schema then referential integrity before publishing. Index nodes by ID, territory, content reference; index incoming/outgoing edges. Graph selectors are pure and progress is injected via read-only adapter. No backend or worker required.

## Contracts
- Node discriminated union: concept, mission, lab. Exactly one reference per kind. IDs stable and namespaced. Territory ID resolves to manifest. One primary territory per mission; secondary associations via edges, not duplicate nodes.
- Edge types: recommended-prerequisite (foundation → advanced), related (symmetric), mitigates (technique → failure mode), contrasts (symmetric), applied-in (concept → mission/lab), extends (foundation → expanded). Explanation and at least one verified lesson ID required. Reject self loops, dangling IDs, duplicate IDs/equivalent edges (canonicalize symmetric pairs), invalid evidence, prerequisite cycles. Ordinary cycles allowed. Editorial review verifies meaning, not merely existence.
- Placement is separate, normalized [0,1], map ID, node ID, anchor and minimum detail level. Overview anchors fixed by manifest; territory placements authored and reviewed for collisions. Do not infer geography from graph layout.
- Expedition: ordered unique required mission IDs, optional lab references and rationale. Required list nonempty, cross-territory, all references resolve. Candidate data never published until reconciled.
- Progress: unique eligible lesson IDs; unknown progress is not zero; empty denominator displays no missions. Status not-started/in-progress/completed only when existing adapter supports it; otherwise unknown. Recommendation independent. Lab history optional, no invented state. Evidence adapter exposes existing records only, no scoring.

## Routes
`/atlas`, `/atlas/territories/:territoryId`, `/atlas/network?focus=...&depth=1`, `/atlas/expeditions`, `/atlas/expeditions/:expeditionId`, `/atlas/directory`. Selection and filters URL state, viewport local. Invalid IDs show recoverable not-found with directory link. Back/forward restores selection; preserve original lesson and lab routes. Use actual route builders from app.

## Graph layout
One hop default, two max, BFS with visited set and stable sorted adjacency. Cap 40 nodes / 80 edges, indicate truncation and provide full textual relationship list. Deterministic radial rings, collision handling and label wrapping; no force animation. Edges have labels, arrows for directional types, pattern plus color. Focus changes via explicit selection, no automatic navigation. Accessible list exposes direction, explanation and destination.

## Trail Guide
Priority: selected expedition next unfinished required mission; resume existing unfinished mission; related available lab; related unfinished mission; unfinished recommended prerequisite; authored starting mission. Unknown progress must not be treated as unfinished. Stable authored order then lexical ID; no random scoring. Explain reason with supporting IDs. Return no recommendation if no eligible candidate. Never imply competency. Suppress unavailable targets.
