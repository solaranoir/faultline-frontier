# Contracts (adapt names to repository)
| Component | Inputs | Behavior / failure handling |
|---|---|---|
| MissionWorkspace | module, activeActivity, existing progress adapter | Preserve route and activity state; invalid activity falls back to manual; never mark complete on navigation |
| MissionHeader | title, category, duration, difficulty, artwork resolver, progress | Compact, fallback family/category art; decorative image alt empty; progress from existing selector |
| ActivityNav | available activities, active, onSelect | Omit absent activities; recommended order manual/lab/check/bench; accessible tabs if panels, links if routes |
| FieldIndex | ordered stable section IDs, active ID | Anchor links, sticky desktop, disclosure mobile, scroll margin; no fabricated headings |
| ManualRenderer | original blocks, optional metadata | Preserve order and content; unknown metadata ignored; unsupported block uses existing renderer |
| FieldNote / Definition | text, variant, anchor | Semantic callouts; no hover-only content; no automatic glossary invention |
| CodeExample | language, code, explanation, optional line annotations | Escape source, copy exact text, local overflow, plain text fallback; no execution |
| CodeComparison | two existing snippets, labels, optional authored diff | Desktop columns, mobile stack; no invented diff or claims |
| Schematic | title, description, SVG or typed nodes | Text alternative, no color-only meaning, responsive viewBox, unique IDs |
| SystemsLabShell | existing simulation state, steps, metrics, callbacks | Render actual state/metrics; absent metrics omitted; preserve reset and step behavior |
| FieldCheckShell | existing quiz state and callbacks | Preserve question types, grading, retry, feedback timing; accessible groups |
| EngineeringBenchShell | existing challenge and callbacks | Preserve editor/verification if present; do not add execution or file tabs unsupported by data |
| MissionDebrief | existing completion selector, actual requirements, next module | Only cleared when existing rules true; last lesson returns to trail; no badge issuance |

## Metadata contract
Optional registry keyed by existing slug; block references must be validated against current content and stable anchor mapping. Missing/invalid metadata must not hide content. Prefer explicit stable anchors; if index-derived, invalidate on content revision. No content duplication in metadata. No changes to core schemas without approval. Reading position only through existing compatible storage; stale anchor falls back to top, no new storage. Preserve in-progress activity state according to existing behavior; document any remount implications. Browser back/forward and deep links must be tested. Never infer completion from scroll position.
