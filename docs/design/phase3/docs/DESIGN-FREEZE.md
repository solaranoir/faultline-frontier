# Approved design freeze — 18 decisions
1. Hybrid Field Manual, Operations Terminal, Expedition Journal.
2. Activity tabs with contextual field index.
3. Frontier scenario followed by engineering translation, only where supported by content.
4. Reusable diagram library plus lesson-specific diagrams.
5. Field Manual, Systems Lab, Field Check, Engineering Bench.
6. Syntax highlighting, copy, annotations and comparisons.
7. Mission debrief based on existing completion requirements.
8. Redesign all existing learning interfaces; prepare later-phase foundations.
9. Compact mission header reusing Phase 2 artwork.
10. Free navigation with recommended activity sequence.
11. Sticky desktop index; collapsible mobile index.
12. React/SVG primitives plus static SVG.
13. Side-by-side desktop, stacked mobile, optional diff.
14. Contextual definitions, callouts and field notes.
15. Comfortable reading width; collapse supplemental material only.
16. Journal styles scenarios, observations and takeaways only.
17. Preserve content; optional presentation metadata.
18. Existing completion rules; restore reading position if supported.

Inherited: Frontier Modernism, Midnight Watch default, High Noon alternate, Fraunces / Inter / IBM Plex Mono and existing semantic tokens. No new simulation mechanics, execution engine, grading, persistence architecture, territory map, personal notes or Field Passport. Existing routes, IDs and content remain authoritative. Missing activities omitted. Do not invent narrative or telemetry. No new dependencies without architecture approval.

## Implementation defaults (verify at audit)
Workspace max 1440px; index 200–240px; reading column 680–800px and max 75ch; optional annotation margin 180–220px only when space permits. Body 17–18px / 1.7; title 36–48px; headings 26–30px; labels 12–14px; code 14–15px. Proposed breakpoints: >=1024px sticky index, >=1280px optional annotation margin, below 1024px collapsible index; adjust to existing tokens if needed and document. At 320px no page overflow. Tabs wrap or scroll with visible affordance and keyboard access; code scrolls locally. Both themes share layout; diagrams use semantic tokens and labels. WCAG 2.2 AA target. Reduced motion honored.
