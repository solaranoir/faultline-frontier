# Atlas workspace and component contracts

Use existing shell and Phase 1 tokens, Fraunces headings, Inter UI, IBM Plex Mono metadata. Midnight Watch default, High Noon alternate; same layout. Artwork texture outside controls and reading surfaces. Concept boards are illustrative; no Field Passport navigation or fictional progress. Atlas assets are editable schematic foundations, not final illustrated terrain.

Desktop >=1280 map and persistent inspector, 1024–1279 narrower inspector; 768–1023 map above details; <768 atlas/directory switcher and inline details. 44px preferred controls, no horizontal page overflow. Max width 1440, existing shell spacing. Explicit overview → territory → destination selection; zoom does not navigate. Pan, pinch, +/- and fit/reset; clamp viewport, keyboard alternatives, preserve focus. Directory available everywhere, same destinations and filters. Search titles, concepts and territory names, case insensitive; empty and no-match states. Filter territory, kind and supported progress. No hidden destinations due to locks.

Components (proposed paths, reconcile repository):
- AtlasPage: validated graph, manifest, progress adapter, route state; owns selection and filters.
- AtlasMap: terrain and boundaries, landmarks, decorative trails, reviewed relationships, selected expedition, destinations, progress and interaction layers. Props placements, selection, viewport, callbacks. Never reads persistence directly.
- TerritoryInspector: territory ID, resolved missions/labs, progress, onSelect/onNavigate. DestinationBriefing: resolved content, objectives, difficulty, duration, available activities, relationship links; omit absent metadata.
- EngineeringNetwork: focus ID, depth, typed graph, selection callback; deterministic SVG and equivalent relationship list.
- FrontierDirectory: same resolved nodes and filters; keyboard accessible links, grouped by territory.
- ExpeditionDetail: required missions, rationale, supplementary labs, derived progress, route overlay; no new completion writes.
- TrailGuide: recommendation or empty state, reason and existing destination link.

Budget: atlas-specific initial compressed payload <=750 KB (exclude offline reference boards); 40 graph nodes/80 edges; depth <=2; six overview territory markers plus selected route markers. Measure production build and representative mobile; document exceptions before release. Reduced motion, WCAG 2.2 AA contrast, visible focus, accessible names, status text + icon, no drag-only actions. Verify both themes.
