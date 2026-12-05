# Release acceptance matrix

| Gate | Test / evidence | Pass condition |
|---|---|---|
| A | baseline | Existing tests and routes recorded; actual registry and lab availability audited |
| B | schema | Reject invalid discriminants, missing references, duplicate IDs, invalid coordinates, missing evidence |
| B | graph | Reject self edges, symmetric duplicates, prerequisite cycles; ordinary cycles traverse safely |
| B | editorial | Every published edge has reviewed lesson evidence and explanation; all missions mapped once |
| B | geography | Six fixed anchors and landmarks; manifest snapshot and SVG IDs stable |
| C | navigation | Atlas → territory → destination → existing activity; back/forward and invalid deep links recover |
| C | progress | Duplicate IDs count once; unknown and empty denominator not displayed as zero; lab excluded |
| C | directory | Every spatial destination reachable via keyboard and search; equivalent filters |
| D | network | One/two hop deterministic, <=40 nodes <=80 edges; truncation explained; full relationship list |
| D | expeditions | Five reviewed cross-territory sequences; unique required missions; optional labs do not alter denominator |
| D | Trail Guide | Stable order across shuffled inputs; unavailable/unknown candidates excluded where applicable; reason shown |
| E | accessibility | WCAG 2.2 AA target; manual keyboard/screen reader, focus, contrast, reduced motion, touch targets |
| E | responsive | 375, 768, 1024, 1280 widths; both themes; no page overflow; full functionality |
| E | performance | <=750 KB compressed initial atlas assets; record build and mobile measurements |
| E | regression | Existing catalog, lessons, quizzes, simulations, challenges, Phase 4 experiments and completion unchanged |

Use Vitest for pure logic/schema tests, Playwright for navigation and responsive tests, manual accessibility checks. Record actual results; no claimed pass without evidence. No release with unresolved critical failures.
