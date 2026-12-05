# Component contracts (proposed names, adapt existing code)

| Component | Inputs / output | Required behavior |
|---|---|---|
| FrontierHeader | existing routes, theme | brand, working links only, keyboard menu, persisted theme |
| ExpeditionHero | returning flag, artwork | full/compact, live HTML text, decorative image, no layout shift |
| MissionControl | registry, progress, resume candidate | first/returning/completed/empty; one primary CTA |
| TrailProgress | completed count, total | accessible progress, zero-safe, no fabricated completion |
| LessonFilters | categories, status, query | controlled controls, reset, combined AND filtering |
| LessonCatalog | filtered lessons | preserve registry order, stable slug keys, result count |
| LessonCard | lesson, existing progress, artwork | one accessible route link, full title, metadata, summary, status |
| LessonArtwork | slug, family, category | approved mission → family → category → mark; avoid retry loops |
| MissionStatus | existing completion state | text and icon, not color alone |
| CatalogEmptyState | empty reason, reset | distinguish empty curriculum and no matches |
| FrontierFooter | approved attribution, existing links | no dead links |

Resume: latest accessed unfinished lesson only if existing data supports it; otherwise first in-progress in registry order, otherwise first incomplete. New learner: first lesson. Completed nonempty curriculum: Review the Trail scrolls to catalog. Empty curriculum: no lesson CTA, zero progress, helpful message. Do not infer completion from visits. Search trimmed case-insensitive title and description, category and completion combined; default all. Progress counts all lessons independent of filters. Keep existing grading, IDs, routes and storage untouched. Use native links/buttons, visible focus, labelled search, aria-live result count, reduced motion. No nested interactive controls in card links.
