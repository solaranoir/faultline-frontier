# Issue 405: lesson content out of the shared bundle

Branch `phase_8/405-content-split`, stacked on issue 329's branch (PR #408), so the measurements include all 59 modules.

## The problem, measured

Before this change, every page loaded every lesson. `src/content/registry.ts` imported each lesson, simulation, quiz and challenge, and 37 application modules imported the registry. Vite put all of it in one shared `registry` chunk that every route loaded first.

| | Before (59 modules) | After |
|---|---|---|
| Shared `registry` chunk | 1,652 KB, 475 KB gzipped | gone |
| Shared `index` chunk | 717 KB, 213 KB gzipped | 880 KB, 254 KB gzipped (now includes the catalog) |
| Content in the shared bundle | all of it | the catalog: 48.4 KB gzipped |
| One module's content | in the shared chunk | its own chunk, about 12 KB gzipped, loaded on first visit |
| Field Manual renderer, presentation registry, all diagrams | in the shared chunk | `lesson-manual` chunk, 25 KB gzipped, loaded with the first lesson opened |
| `/atlas` page, everything gzipped | about 820 KB (807 KB at 53 modules in the issue) | 441 KB |

## Design

- **One file per module.** `src/content/modules/<slug>.ts` default-exports `{ lesson, simulation, quiz, challenge }`.
- **The registry** (`registry.ts`) imports those files in trail order, and keeps every export it had (`learningPath`, `getLearningModule`, `getModuleActivities` and the rest). It is now for tests and tools only. An ESLint `no-restricted-imports` rule stops application code from importing it. `src/engine/registry.ts` is a different module and is not affected.
- **The catalog** (`catalog.json`, read through `catalog.ts`) is the trail without content. Each module keeps:
  - the lesson without its blocks;
  - the simulation's id, title and step ids;
  - the quiz's id, title, passing score, and each question's id and prompt;
  - the challenge's id, title, difficulty, whether it is optional, and each test's id, test id, name, points and visibility.

  These are exactly what navigation, the trail, the Atlas, bounties, the passport, the Marshal's Log and progress use. Every catalog field is a structural subset of the full module, so a full module can be passed wherever a catalog module is expected (the tests rely on this). `catalog.ts` has the same helper names as the registry, so most importers only changed one import line.
- **The catalog is generated**, not hand-written. `catalog.test.ts` compares `catalog.json` with `summarize()` applied to the full registry, and fails if they differ. Regenerate it after any content change:

      UPDATE_CONTENT_CATALOG=1 npx vitest run src/content/catalog.test.ts

  This follows the registry baseline's pattern.
- **Bodies on demand.** `bodies.ts` loads a module's content with a lazy `import.meta.glob` over `modules/*.ts`, one chunk per module. It caches each result for the session and shares one request between callers. `loadChallenge()` serves the fake runner.
- **Pages.** The lesson, simulation, quiz and challenge pages render the mission header, breadcrumb and tabs from the catalog at once. Only the activity waits, in `ModuleBody`:
  - while loading, "Loading the mission…" (`role="status"`);
  - on failure, an alert ("This mission didn't load. Check your connection, then try again. Your progress is safe.") with a Try again button.

  Content that is already loaded renders immediately, so revisiting a lesson never flashes the loading state. The Field Manual's section index appears with the lesson text.
- **The Field Manual's code.** Diagrams and presentation entries grow with every lesson too, so `LessonViewer`, `resolvePresentation` and, through them, `diagrams.ts` load as one `lesson-manual` chunk (`src/components/lessons/lesson-manual.ts`) the first time a learner opens a lesson's Field Manual. The lesson page waits for both that chunk and the lesson's content, with the same loading and retry states.

## Things the issue asked to check

- **Registry importers that need content:** only the four activity pages, and the fake runner (which now loads the challenge). The others needed only the catalog: the Atlas, bounties, the passport labels, the log's copy, mastery, NextStep, the mission debrief and nav, and the home page. The concept map and the Field Reference never imported content.
- **Offline and PWA:** the app has no service worker and no precaching, so there's nothing to change. A dropped connection on a first visit shows the retry alert, and progress lives in local storage either way.
- **Prerendering and SEO:** none in this app.
- **Presentation and diagrams in the shared chunk:** checked by searching the built `index` chunk for diagram labels; none remain after the `lesson-manual` split.
- **Tests that walk every lesson body** (the registry baseline, the presentation guards, the highlight test, the concept map): unchanged, because they still read the full registry. The test setup preloads every module and the Field Manual's code, so existing component tests still render synchronously. New tests clear that cache to exercise the loading path:
  - `bodies.test.ts`: one module file per trail module; each loads the registry's exact module; requests are deduplicated; unknown slugs return nothing;
  - `ModuleBody.test.tsx`: loading, loaded, a failed load and retry;
  - `on-demand-content.test.tsx`: real routes for a lesson and its three activities.
- **Budgets:**
  - the Atlas payload is back to the kit's 750 KB (`e2e/atlas-journey.spec.ts`), measured at 441 KB;
  - a new catalog budget of 80 KB gzipped (`catalog.test.ts`), measured at 48.4 KB, which is about 0.8 KB per module.

## Not changed

- **Progress and sync budgets.** These grow with graded items, not with bundle size, as the issue says.
- **The remaining weight in `index`.** The rest of the 254 KB is application code shared by every route (React, the router, zod, the progress, bounty and passport engines) plus the lesson-proportional data those engines need: the catalog (48 KB), the concept map and bounties. A build check found no lesson text or diagram labels in it. Splitting it further is a separate decision.

## Adding a lesson now

1. Write the lesson, simulation, quiz and challenge files as before.
2. Add `src/content/modules/<slug>.ts`, which combines them.
3. Import it in `registry.ts` at its trail position.
4. Regenerate the catalog with the command above.
