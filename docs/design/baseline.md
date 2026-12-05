# Phase 7 pre-redesign baseline

Recorded 2026-12-05 from `main` at `824105f` (merge of #131), before any Phase 7 change. This is the reference that every Phase 7 sub-phase compares against (#83, tracker task P1-01). Later architecture gates (#94, #96, #101, #108, #114) re-audit only what changed since.

## Toolchain

| Item | Version |
|---|---|
| Node (mise, CI) | 22.23.4 (CI uses `node-version: "22"`) |
| React / React DOM | 19.3.1 |
| React Router (`react-router-dom`) | 7.18.5 |
| Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`) | 4.3.5 |
| Zod | 4.6.7 |
| Vite | 8.3.8 |
| TypeScript | 6.0.3 (`erasableSyntaxOnly`) |
| Vitest | 5.1.0 (jsdom) |
| Playwright (`@playwright/test`) | 1.65.2, with `@axe-core/playwright` 4.14 |
| Monaco (`monaco-editor`, `@monaco-editor/react`) | 0.58, 4.7.0 |
| Python runner (`services/runner`) | Python 3.12, uv 0.13.7 |

Package scripts: `dev`, `build` (`tsc -b && vite build`), `lint` (`eslint .`), `preview`, `test` / `test:run` / `test:coverage` (Vitest), `test:e2e` / `test:e2e:ui` (Playwright). There is no icon library, no font package and no CSS beyond `src/index.css`.

## Routes

All routes are declared in `src/components/learning/LearningRoutes.tsx`. There is no layout route and no shared header; each page renders its own `<main>`.

| Route | Page component | Renders |
|---|---|---|
| `/` | `LessonCatalogPage` | In-page header ("Noir Forge // Field Training", h1 "Faultline Frontier"), trail completion `<progress>`, link to the Field Reference, ordered list of lesson cards |
| `/reference` | `ReferencePage` | Field Reference: search, section filter (`aria-pressed` buttons), entry cards with code |
| `/lessons/:slug` | `LessonPage` → `LessonViewer` | Breadcrumb link "FAULTLINE FRONTIER / ALL LESSONS", `LessonHeader`, `ActivityStrip`, `LessonContent`, `LessonProgress` ("Marshal's Log"), `LessonActivities`, next-lesson link |
| `/lessons/:slug/simulation` | `SimulationPage` → `SimulationPlayer` | Guided step-through simulation, `NextStep` |
| `/lessons/:slug/lab` | `LabPage` → `LabPlayer` | Interactive fault-injection lab (5 lessons), `NextStep` |
| `/lessons/:slug/quiz` | `QuizPage` → `QuizPlayer` | Knowledge Check form and `QuizResults`, `NextStep` |
| `/lessons/:slug/challenge` | `ChallengePage` → `ChallengeWorkspace` | Proving Grounds: instructions, public tests, Monaco editor, `SubmissionResults`, `NextStep` |
| `*` | `NotFoundPage` | "Lost beyond the frontier" and a link to the trail. Unknown slugs and missing activities also render it. |

Two routes were added after the kits' December 4 snapshot was taken and are not in the kits: `/reference` and `/lessons/:slug/lab`. Phase 7.1 restyles them like the other pages.

The document title is the static `faultline-frontier` on every route; the favicon is the Vite default `public/favicon.svg`. `public/icons.svg` is unused.

## Content registry

Source: `learningPath` in `src/content/registry.ts`, plus `labsByLesson` in `src/content/labs/index.ts` and `referenceEntries` in `src/content/reference.ts`.

- **34 modules**: 31 `distributed-systems`, 3 `python`. Difficulty: 20 intermediate, 14 advanced. All 34 are `published`.
- The schema's lesson categories are `distributed-systems` and `python` only. (Issue #83 mentioned a 35th `reliability` module; it is not on `main`. Simulations have their own category enum, which includes `reliability`.)
- **Reconciled with `docs/design/phase1/docs/lesson-inventory.csv`:** the same 34 slugs, and every title, category, difficulty and duration matches. No lesson has been added or removed since the kit snapshot. What the CSV does not record is the activity matrix below and the two later routes.
- Longest lesson title: 87 characters ("The Green Dashboard Incident: Percentiles, Burn Rates, and Traces That Survive Queues").
- Field Reference: 60 entries, code in `python` and `sql`.

### Activity matrix (from registry references, not file counts)

Every module has a lesson, a simulation and a quiz. 15 have a coding challenge, 5 have an interactive lab. There are 14 files under `src/content/challenges/`; the 15th challenge (`circuitBreakerChallenge`) is exported from `src/content/lessons/circuit-breaker.ts`, as the kit warns.

| # | Slug | Category | Sim | Quiz | Challenge | Lab |
|---|---|---|---|---|---|---|
| 1 | circuit-breaker-recovery | distributed-systems | yes | yes | yes (embedded in lesson file) | |
| 2 | graceful-degradation | distributed-systems | yes | yes | | |
| 3 | duplicate-writes | distributed-systems | yes | yes | | |
| 4 | taskgroup | python | yes | yes | | |
| 5 | to-thread | python | yes | yes | | |
| 6 | context-vars | python | yes | yes | | |
| 7 | distributed-systems-failure-recovery-01 | distributed-systems | yes | yes | | |
| 8 | deadlines-and-concurrency | distributed-systems | yes | yes | | |
| 9 | backpressure-and-failures | distributed-systems | yes | yes | | |
| 10 | service-boundaries | distributed-systems | yes | yes | | |
| 11 | outbox-and-replay-safety | distributed-systems | yes | yes | | |
| 12 | sagas-and-clock-skew | distributed-systems | yes | yes | | |
| 13 | replication-and-quorums | distributed-systems | yes | yes | | |
| 14 | data-distribution-and-repair | distributed-systems | yes | yes | | |
| 15 | testing-assumptions | distributed-systems | yes | yes | | |
| 16 | poison-messages-and-shedding | distributed-systems | yes | yes | | |
| 17 | retries-and-shutdown | distributed-systems | yes | yes | | |
| 18 | tail-latency-and-isolation | distributed-systems | yes | yes | | |
| 19 | controlling-downstream-work | distributed-systems | yes | yes | | |
| 20 | recovery-stampede | distributed-systems | yes | yes | yes | |
| 21 | last-item | distributed-systems | yes | yes | yes | yes |
| 22 | expiring-claim | distributed-systems | yes | yes | yes | yes |
| 23 | what-happened-vs-known | distributed-systems | yes | yes | | |
| 24 | vanishing-checkpoint | distributed-systems | yes | yes | yes | yes |
| 25 | cache-creek | distributed-systems | yes | yes | yes | yes |
| 26 | overloaded-outpost | distributed-systems | yes | yes | yes | yes |
| 27 | noisy-neighbor | distributed-systems | yes | yes | yes | |
| 28 | adaptive-limits | distributed-systems | yes | yes | yes | |
| 29 | phantom-commit | distributed-systems | yes | yes | yes | |
| 30 | out-of-order | distributed-systems | yes | yes | yes | |
| 31 | snapshot-smuggler | distributed-systems | yes | yes | yes | |
| 32 | green-dashboard | distributed-systems | yes | yes | yes | |
| 33 | two-version-frontier | distributed-systems | yes | yes | yes | |
| 34 | stale-marshal | distributed-systems | yes | yes | yes | |

### Content and quiz types in use

- **Content blocks:** `text`, `code` and `callout` all appear in all 34 lessons. Every lesson has at least one code block with an `explanation`.
- **Callout variants:** `tip` (31 lessons), `important` (31), `warning` (18). Rendered with a coloured left border and the variant name as a label; no icon.
- **Code languages:** `python` (34 lessons), `sql` (2: duplicate-writes, service-boundaries). Code blocks have no copy button.
- **Quiz question types:** `single-choice` (34 quizzes), `true-false` (33), `multiple-choice` (32). `distributed-systems-failure-recovery-01` uses single-choice only; `testing-assumptions` has no multiple-choice.
- **Optional schema fields actually used:** lesson `prerequisites` (30 lessons, rendered as raw IDs), `tags` (34, not rendered), code `explanation` (34). Lesson `simulationId`, `quizId` and `codingChallengeId` are not used for wiring; the registry is.

## Progress storage

- `localStorage` key `faultline-frontier:progress:v1`, schema `version: 1` (`src/progress/progress-schema.ts`), validated with Zod on load. Corrupt or invalid data falls back to empty progress.
- Per lesson: `lessonCompletedAt`, `simulationCompletedAt`, `quizAttempts[]`, `challengeAttempts[]` (added later with a default).
- **Completion rules** (`getLessonCompletion`): milestones are lesson completed, plus simulation completed if the module has a simulation, quiz passed (any attempt) if it has a quiz, and challenge passed (any accepted attempt) if it has a challenge. Percentage is `round(completed / total × 100)`. Labs do not count toward completion. The trail counts a lesson as "fully cleared" at 100%.
- Challenge drafts are stored separately per challenge (`src/components/challenges/challenge-drafts.ts`).
- There is no theme or other preference storage.

## Colour and typography in use

`src/index.css` defines five Tailwind 4 `@theme` colours and sets the body to them with `font-family: system-ui, sans-serif`. There are no font, radius, shadow, spacing or type-scale tokens. The whole app is dark; there is no `prefers-color-scheme` handling.

| Token | Value |
|---|---|
| `--color-frontier-bg` | `#101820` |
| `--color-frontier-panel` | `#1c2933` |
| `--color-frontier-amber` | `#e8a94d` |
| `--color-frontier-teal` | `#57c6bc` |
| `--color-frontier-text` | `#edf2f4` |

Colour classes and literals by file under `src/components`:

| File | Classes and literals |
|---|---|
| `learning/LessonCatalogPage.tsx` | `bg-frontier-bg`, `bg-frontier-panel`, `text-frontier-{amber,teal,text}`, `text-frontier-text/{70,75,80}`, `border-white/10`, `accent-amber-400` |
| `learning/ReferencePage.tsx` | `bg-frontier-{bg,panel,amber}`, `text-frontier-{amber,bg,teal,text}`, `text-frontier-text/{70,80,85}`, `border-frontier-amber`, `border-white/{10,20}`, `bg-black/{30,40}`, `outline-frontier-amber` |
| `learning/LessonPage.tsx` | `text-frontier-teal` |
| `learning/LessonProgress.tsx` | `bg-slate-800`, `border-slate-700`, `text-slate-{100,300,950}`, `text-amber-400`, `bg-amber-500` |
| `learning/NextStep.tsx` | `bg-amber-500`, `text-slate-950` |
| `learning/{Simulation,Quiz,Challenge,Lab}Page.tsx`, `NotFoundPage.tsx` | `text-teal-400` |
| `lessons/LessonViewer.tsx` | `bg-frontier-bg`, `text-frontier-{teal,text}`, `border-white/10` |
| `lessons/LessonHeader.tsx` | `bg-frontier-panel`, `text-frontier-{amber,teal}`, `text-frontier-text/80`, `border-frontier-teal/30` |
| `lessons/LessonContent.tsx` | `bg-frontier-panel`, `bg-black/40`, `text-frontier-teal`, `text-frontier-text/90`, `border-frontier-{teal,amber}`, `border-red-400`, `border-white/10`, `outline-frontier-amber` |
| `lessons/LessonActivities.tsx` | `bg-slate-800`, `border-slate-700`, `text-slate-{300,950}`, `text-amber-400`, `bg-amber-500`, `text-frontier-teal`, `border-white/20`, `border-frontier-amber` |
| `simulations/*` | `bg-slate-{800,800/70,900}`, `border-slate-{600,700}`, `text-slate-{100,200,300,400,950}`, `text-amber-{300,400}`, `bg-amber-500`, `border-amber-400`, `text-teal-300`, `border-teal-700/40`, `accent-teal-400` |
| `quizzes/*` | `bg-slate-{800,900}`, `border-slate-{600,700}`, `text-slate-{100,300,400,950}`, `text-amber-400`, `bg-amber-500` |
| `challenges/ChallengeWorkspace.tsx` | `bg-frontier-panel`, `text-frontier-amber`, `text-frontier-text/{70,80,90}`, `border-frontier-amber/60`, `border-red-400`, `border-slate-500`, `bg-amber-500`, `text-slate-950` |
| `challenges/SubmissionResults.tsx` | `bg-frontier-panel`, `bg-black/40`, `text-frontier-text/{70,80}`, `border-emerald-400`, `border-frontier-amber`, `border-red-400`, `border-slate-400`, `border-white/10` |
| `challenges/CodeEditor.tsx` | `bg-[#1e1e1e]`, `border-white/10`, `text-frontier-text/70` |
| `challenges/MonacoCodeEditor.tsx` | Monaco theme `faultline-dark` (base `vs-dark`, comment colour `#6A9955` for 5.0:1 on `#1E1E1E`) |
| `labs/LabPlayer.tsx` | `bg-frontier-panel`, `text-frontier-{amber,teal}`, `text-frontier-text/{70,80,90}`, `border-red-400`, `border-slate-500`, `border-white/{10,20}`, `bg-black/30`, `bg-amber-500`, `text-slate-950`, `accent-amber-400` |
| `labs/Sparkline.tsx` | `bg-frontier-panel`, `text-frontier-text/70`, SVG stroke `#f59e0b` |

`src/components/lessons/LessonViewer.tsx.save` is a tracked editor backup of an older `LessonViewer`; it is not imported anywhere.

Status glyphs used as icons: ✓ / ○ in `LessonProgress` and `ActivityStrip`, "✓ Done" in `LessonActivities`, → in `LessonPage` and `NextStep`, ✓ ✗ ! – in `SubmissionResults` (with screen-reader text), "✓ Cleared" in `LessonCatalogPage`, "✓ Met" / "✗ Not met" in `LabPlayer`, ← in `ReferencePage`.

## Test suites

| Suite | Command | Covers |
|---|---|---|
| Vitest + RTL (28 files) | `npm run test:run` | Schemas and runner contract, registry and content invariants, progress storage and provider, runner clients (fake, HTTP, polling), simulation engine models, and component tests for `LessonViewer`, `QuizPlayer`, `SimulationPlayer`, `ChallengeWorkspace`, `LabPlayer`, `ReferencePage`, `LearningRoutes`, `App` |
| Playwright, desktop (Desktop Chrome) and mobile (Pixel 7) | `npx playwright test` | Runs against the production build with the fake grader (`VITE_RUNNER=fake`). `accessibility.spec.ts`: axe (WCAG 2.0/2.1/2.2 A and AA) on the catalog, every lesson, a simulation, quiz and results, every challenge before and after a submission, every lab, the Field Reference and the not-found page; 320px reflow for the Field Reference, every lab, every quiz and every simulation. `learner-journey.spec.ts`: completing each of the 34 lessons end to end with progress surviving reload, not-found, corrupt progress. `proving-grounds.spec.ts`: challenge workspace flows. `failure-range.spec.ts`: each interactive lab opens from its lesson and judges its goals. |
| ESLint | `npm run lint` | TypeScript, React hooks, React refresh rules |
| Type check and build | `npx tsc -b`, `npm run build` | App, test and e2e projects |
| Runner (`services/runner`) | `uv run ruff check`, `uv run ruff format --check`, `uv run pytest` | Runner API, grading, sandbox policy; the Docker isolation tests run only where the sandbox image is built (CI `sandbox` job) |

There are no screenshot tests, no tablet viewport, and no reduced-motion, forced-colors or theme checks.

## Baseline results (2026-12-05, macOS, `main` at `824105f`)

| Check | Result |
|---|---|
| `npm run lint` | pass, no warnings |
| `npx tsc -b` | pass |
| `npm run test:run` | 268 passed, 28 files |
| `npm run build` | pass (Vite warns that the main and Monaco chunks exceed 500 kB; not a failure) |
| `npx playwright test` | 362 passed (181 desktop, 181 mobile) |
| Runner `ruff check` / `ruff format --check` | pass / 56 files formatted |
| Runner `pytest` | 94 passed, 17 skipped (Docker sandbox image not built locally) |

There are no existing failures to link to issues.

## Baseline screenshots

`docs/design/baseline/` holds JPEG screenshots of the pre-redesign app at 360, 768, 1024 and 1440px:

| File prefix | Page |
|---|---|
| `home-empty` | `/` with no progress |
| `home-partial` | `/` with the first lesson cleared and the second started |
| `lesson` | `/lessons/circuit-breaker-recovery` |
| `simulation-in-progress` | its simulation at step 2 of 4 |
| `quiz-results` | its quiz after a passing submission |
| `challenge` | its challenge workspace with Monaco loaded |
| `lab` | `/lessons/last-item/lab` after "Skip to end" |
| `reference` | `/reference` (first screen only; the full page is very long) |
| `not-found` | `/nowhere` |

They are full-page captures except where noted. They are produced by `e2e/baseline-screenshots.spec.ts`, which is skipped in normal runs. To regenerate them (only meaningful on a pre-redesign commit):

```sh
BASELINE_SCREENSHOTS=1 npx playwright test baseline-screenshots --project=desktop
```

These are reference images for review, not assertions. The pixel-comparison harness with committed baselines in both themes is a separate deliverable (#80).
