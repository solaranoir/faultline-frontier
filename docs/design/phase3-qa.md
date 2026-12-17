# 7.3 Frontier Field Manuals: QA and release report (#100)

This is QA of the Field Manuals on `phase_7a/7a.0` at `4570730`, after #302, #304 and #305 merged (2026-12-11). It covers every row of the kit's test matrix (`docs/design/phase3/testing/TEST-MATRIX.md`) and every task, P3-07-01 to P3-07-11, with the evidence for each. Defects found during QA are fixed in this PR or filed; the list is at the end.

## Commands, versions and outcomes (P3-07-11)

Versions:
- Node 22.23.4
- Playwright 1.65.2 (the image `mcr.microsoft.com/playwright:v1.65.2-noble` for visual)
- Vitest 5.1.0
- Vite 8.3.6
- React 19.3.1
- Python 3.12.16 (runner)

| Check | Command | Result |
|---|---|---|
| Lint | `npx eslint . --ignore-pattern '.claude/**' --ignore-pattern 'prototypes/**'` | pass |
| Types | `npx tsc -b` | pass |
| Unit | `npx vitest run` | 79 files, 1539 tests passed |
| Build | `npx vite build` | pass |
| End to end | `npx playwright test` (projects: desktop, mobile, desktop-midnight, mobile-midnight) | 1322 passed, 172 skipped (by design: per-project skips) |
| Visual | `sh e2e/visual-docker.sh` | 120 passed, no diffs |
| Runner | `services/runner: .venv/bin/python -m pytest -q` | 385 passed |
| This PR's specs | `npx playwright test e2e/diagrams.spec.ts e2e/field-manual-qa.spec.ts` | 169 + 5 passed |

**Not run:**
- The learner log API's PostgreSQL suite. It needs the database container, and CI runs it on every PR ("Learner log API").
- The full-stack container jobs (runc and runsc). They run only in CI.

## Matrix

| Matrix row | Evidence |
|---|---|
| **Baseline comparison** (P3-07-01) | `registry-baseline.test.ts`: every module, its trail order, activities, quiz answer keys, simulation step counts, passing scores and challenge ids match the committed baseline. Baseline changes in 7.3 were each approved by the owner (#296, #298, #301, #302). The 120 visual baselines pass in both themes at 360, 768, 1024 and 1440 px. |
| **Registry: every lesson renders its blocks in order** | `manual.test.tsx` "renders every block, in order, with its original text", for all 34 lessons, with code compared byte for byte. |
| **Unknown or invalid metadata doesn't break rendering** | `presentation.test.ts` "at runtime a mismatched entry is dropped and nothing else changes" and "reports drift and bad metadata, and drops it at runtime". |
| **Missing activity omitted; invalid slug** | `LessonViewer.test.tsx` "hides activities when none are configured"; `LearningRoutes.test.tsx` "handles an unknown lesson" and "handles an unknown route"; axe on the not-found page (`accessibility.spec.ts`). |
| **All lesson routes smoke** (P3-07-02) | `learner-journey.spec.ts`: every one of the 34 lessons, from the lesson through simulation and quiz, then reload. `accessibility.spec.ts`: axe on every lesson in both themes, and reflow at 320 px for every lesson, simulation, quiz and challenge. |
| **Navigation: free movement, back and forward, no completion side effects** | `workspace.test.tsx` "moves between activities through the tabs, and back" and "opening the lesson and switching every tab records nothing"; `continuity.test.tsx` "visiting, scrolling and moving between activities record nothing"; `LearningRoutes.test.tsx` (catalog to lesson and back, breadcrumb). |
| **Anchor focus and mobile disclosure** | `workspace.test.tsx` "moves focus to the section, updates the hash and marks it current", "opens a deep link at its section", "jumps without smooth scrolling when the learner prefers reduced motion", and "below 1024px, the disclosure button exposes aria-expanded and works by keyboard". |
| **Stale anchor** | New: `field-manual-qa.spec.ts` "a link to a section that no longer exists still opens the lesson". The lesson renders with no page error. |
| **Code: exact clipboard bytes, no HTML injection, annotations, comparisons** | `manual.test.tsx` "copies the exact source: tabs, trailing spaces and blank lines", "never injects HTML from text or code", "marks an annotated line and lists its note by line number", "shows a comparison as a labelled group"; `presentation.test.ts` rejects comparison labels longer than a column heading. `quality.spec.ts` "SQL code" in both themes. Comparisons that clipped long lines were removed during the content refactors (#296, #298). |
| **Diagrams: subject-matter review** (P3-07-10) | Each of the 21 placed diagrams records what it was checked against in `reviewedAgainst` (`src/content/diagrams.ts`), and its PR records the review. In this QA, every diagram was re-read in both themes at 1440 px from a contact sheet. One cosmetic defect was found and fixed (below). Diagrams were re-checked after content changes: `breaker-states` (#288), `fallback-decision` (#292), `phantom-post` (#290), `taskgroup-failure` (#289), `to-thread-ownership` (#291) and `retry-amplification` (#285). |
| **Diagrams: title, description, prose, colour, marker ids** | `Schematic.test.tsx`: visible title naming the SVG, labelled edges, failure edges differing by pattern, "inactive" in words, semantic tokens only, unique marker ids. `e2e/diagrams.spec.ts`: for every diagram, the accessible name is the title, the description is the prose, and all ids on the page are unique. |
| **Diagrams: both themes and narrow viewports** (P3-04-09) | `e2e/diagrams.spec.ts`: every diagram at 320, 768, 1024 and 1440 px, in High Noon and Midnight (168 tests). It checks that text never renders below 9 px, that scrolling boxes can take keyboard focus, that nothing scrolls at 1440 px, that the page doesn't overflow, and that axe passes at 320 px. |
| **Simulation regression** (P3-07-08) | `SimulationPlayer.test.tsx` (initial state, advance, back, reset, no step past the end, text read from the data); `registry-baseline.test.ts` (step counts); the journey specs complete every simulation. 7.3 added no controls or metrics. Simulation text edits in the refactors kept every step id. |
| **Quiz regression** (P3-07-07) | `QuizPlayer.test.tsx` (all questions, submission gating, pass, retry clears answers); `quiz-utils.test.ts` (grading per type); `quality.spec.ts` "every quiz type" in both themes; `registry-baseline.test.ts` (answer keys and passing scores); journeys pass every quiz. |
| **Challenge regression** (P3-07-08) | `proving-grounds.spec.ts` (starter code, rejected and accepted solutions, timeouts, the challenge counted in progress). Runner pytest: every reference solution accepted and every starter rejected (`test_harness.py`). No new runtime. One grader was tightened in #302, with the owner's approval. |
| **Continuity and progress** (P3-07-09) | `continuity.test.tsx` (new, partial, cleared, last lesson, previous and next, no side effects); `progress-integration.test.tsx`, `ProgressProvider.test.tsx`, `progress-storage.test.ts` (reload and persistence); the journey specs reload and keep progress. `budgets.test.ts`: the worst-case progress size stays under the budget, raised to 500 KB in #302 (ADR 0004 §8). |
| **Responsive: 320, 375, 768, 1024, 1440; no page overflow** (P3-07-04) | `accessibility.spec.ts` reflow at 320 px (every lesson route) and at 375 px (home); `quality.spec.ts` text spacing and the keyboard walkthrough at each width; visual baselines at 360, 768, 1024 and 1440 px; `diagrams.spec.ts` at 320, 768, 1024 and 1440 px. |
| **200% zoom and 400% reflow** | `quality.spec.ts` "200% zoom" on the core screens, Field Manual lessons included. 400% reflow on a 1280 px viewport is the 320 px reflow check above. |
| **Both themes** (P3-07-03) | Visual baselines in High Noon and Midnight; `accessibility.spec.ts` runs in both themes; `diagrams.spec.ts` sets each theme itself; the diagram contact sheets reviewed for this report. |
| **Keyboard; focus visible and not obscured** (P3-07-05) | `quality.spec.ts` "keyboard walkthrough" and "the focus ring stays visible". New: `field-manual-qa.spec.ts` tabs through a whole lesson at 375, 1024 and 1440 px and checks that every focused element is on screen and not covered by another element, including the sticky Field Index (WCAG 2.2 2.4.11). |
| **Screen reader** (P3-07-05) | Deferred to the end-of-Phase-7 screen-reader pass, #254 (owner decision, 2026-12-08, as in 7.2). The accessible names and descriptions it would use are covered above. |
| **Contrast and reduced motion** (P3-07-06) | `src/theme/contrast.test.ts` (every token pair, both themes); axe colour-contrast in both themes on every lesson; `quality.spec.ts` "reduced motion" and "forced colours"; the index jump honours reduced motion (above). |

## Acceptance criteria

- **Every matrix row has evidence:** yes, above. The screen-reader pass is deferred to #254 by owner decision. The learner log API and full-stack jobs run in CI only.
- **Workspace screenshot baselines are committed in both themes:** yes, in `e2e/__screenshots__/`: the lesson, simulation, quiz, challenge and element shots, in High Noon and Midnight at four widths.
- **No release with regressions or unreviewed required diagrams:**
  - All 18 high-value diagrams are built and reviewed (#85 P3-04-08), along with the three seed diagrams.
  - The six medium diagrams are deferred to their lessons' refactors by owner decision. They are not required for 7.3.
  - The full suite passes, and no regressions are open.
- **A release report:** this document.

## Defects and findings

| Finding | Severity | Status |
|---|---|---|
| Wide diagrams shrank to fit the column, so 11 px labels rendered at about 7 px on tablets (`expand-contract` at 64%) | Medium | Fixed in #305: a 9 px minimum, scrolling inside the box below it, and the two widest redrawn |
| `e2e/diagrams.spec.ts` (#305) ran only in High Noon, because the Midnight projects run just `accessibility.spec.ts`; #305's description said both themes | Low (test coverage) | Fixed in this PR: the spec sets each theme itself (168 tests) |
| Focus not obscured and stale anchors had no test | Low (test coverage) | Fixed in this PR: `e2e/field-manual-qa.spec.ts` |
| `to-thread-ownership`: the dotted "Cancel can't stop a running call" arrow ran through the executor boundary's label | Low (cosmetic) | Fixed in this PR: rerouted into worker-1 from the right |
| #285: retry amplification counted three layers over two hops | Medium (content) | Fixed in #304 (three retrying layers) |
| Progress budget exceeded after new quiz questions (450.1 KB) | Low | Fixed in #302 (budget raised to 500 KB, owner decision) |

## Deferred work and open items

- **#254:** the screen-reader pass at the end of Phase 7.
- **Six medium diagrams:** deferred to their lessons' refactors (`docs/design/phase3-diagram-audit.md`).
- **Content refactors paused** after context-vars (owner, 2026-12-11). The rest are in `refactors/`; related tickets #287, #294 and #297.
- **`main` holds back lessons 5 onward on the trail** (#303, `src/content/release.ts`). `phase_7a/7a.0` doesn't have that change yet. When `main` and `phase_7a/7a.0` are next synced, `READY_LESSON_COUNT` can rise to 6, now that to-thread and context-vars are refactored.

## Sign-off

Ready for owner sign-off. No open decisions block 7.3. The deferred items above are recorded with owners.
