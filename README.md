# ⚡ Faultline Frontier

**Learn the systems. Break the systems. Build them better.**

Faultline Frontier is an interactive academy for Python backend engineering: distributed systems, concurrency, database correctness and failure recovery. The core loop is **Learn → Experiment → Code & Test → Track Mastery**. It is developed under **Noir Forge**.

## What's in it

| Area | What the learner gets |
|---|---|
| **Lessons** | Modules on a single learning path (`src/content/registry.ts`, one file per module in `src/content/modules/`), each with a lesson, a guided simulation and a quiz. The app ships a small catalog (`src/content/catalog.json`) and loads each module's content when a page needs it; after changing content, run `UPDATE_CONTENT_CATALOG=1 npx vitest run src/content/catalog.test.ts`. Lessons come from the original six-lesson tutorial and the Daily Engineering Brief editions. |
| **The Proving Grounds** | 17 graded Python challenges, plus 3 optional beginner warm-ups, in a Monaco editor. The runner API evaluates them with pytest (including hidden tests) inside a disposable, network-less sandbox. |
| **The Failure Range** | 5 deterministic fault-injection labs on a seeded virtual-time engine: timeouts and retries, lease expiry and fencing, checkpoint crashes, circuit-breaker recovery, and the last-item race. The same seed and settings always give the same run. |
| **Bounty Board** | One bounty a day (`/bounties`), chosen deterministically from 57 quizzes, challenges and labs the learner can already take on. Three ranks (Greenhorn, Deputy, Marshal), late claims within a week, and an exportable history. No streaks, countdowns or currency. |
| **Frontier Expeditions** | The Land Office Rush (`/expeditions/land-office`): a four-stage project that builds a land-claims service with FastAPI and SQLite, then keeps it correct through a concurrent rush and injected faults. Each verification runs that stage's tests and every earlier stage's in a project sandbox, with hidden tests, a fixed seed, three hints a stage and a walkthrough once it passes. Drafts are saved in the browser, and results feed the Marshal's Log. |
| **Field Reference** | A glossary and pattern reference that links back into the lessons (`/reference`). |
| **Marshal's Log** | Every attempt with its per-question and per-test detail (expedition stages included), mastery of 24 concepts (states, not scores), open mistakes and up to five recommended next steps, each with its reason (`/log`). Export and delete are on the same page. |
| **Progress and sync** | Progress and bounty history are saved in the browser, which stays the source the app reads. Sync is optional: an anonymous recovery code carries the history to another device through the learner log service. It never stores source code. |

## Roadmap

From [`docs/Faultline_Frontier_Feature_Roadmap.pdf`](docs/Faultline_Frontier_Feature_Roadmap.pdf):

| Phase | Feature | Status |
|---|---|---|
| 1 | Interactive Lesson Engine | ✅ Done |
| 2 | The Proving Grounds: secure, graded coding challenges | ✅ Done |
| 3 | The Failure Range: five repeatable fault-injection labs | ✅ Done (#126) |
| 4 | Bounty Board: daily challenges, prerequisites, progression, rewards, history | ✅ Done (#132) |
| 5 | Marshal's Log: attempts, mastery and recommendations that survive sessions | ✅ Done (#173) |
| 6 | Frontier Expeditions: a multi-stage project with automated verification | ✅ Done (#182) |

A separate visual and experience redesign (Phase 7, #81) is planned from the design kits in [`docs/design`](docs/design/README.md). The kits' folder numbers (`phase1`–`phase6`) are redesign sub-phases 7.1–7.6, not roadmap phases.

## Technology

- **Frontend:** React, TypeScript, Vite, Tailwind CSS 4, React Router, Monaco Editor, Zod
- **Runner API:** Python 3.12, FastAPI and uv ([`services/runner`](services/runner)), grading with pytest in Docker sandboxes (gVisor in production)
- **Learner log API:** Python 3.12, FastAPI and PostgreSQL 17 ([`services/log`](services/log)), for optional sync
- **Quality:** Vitest and React Testing Library, Playwright with axe-core (desktop and mobile), ESLint, ruff and pytest, plus GitHub Actions CI
- **Tooling:** mise pins Node 22, Python 3.12 and uv (`mise.toml`)

## Quickstart: run a demo

No grader, Docker or Python is needed for a demo. You need Node 22: `mise install` sets it up, or use any Node 22.

```bash
git clone https://github.com/solaranoir/faultline-frontier.git
cd faultline-frontier
npm ci
npm run dev                 # VITE_RUNNER is unset: no grader
```

Open http://localhost:5173.

**What a no-grader demo includes:**
- lessons, simulations and quizzes;
- the Failure Range labs;
- the Bounty Board and Field Reference;
- the Marshal's Log, with progress saved in the browser.

Challenges and expedition stages open in the editor and keep their drafts, but **Submit is turned off**, with a note explaining why. On the learning trail, only the first lessons link for now; the rest show as "Not ready yet" (`READY_LESSON_COUNT` in `src/content/release.ts`).

To demo the production build instead, run `npm run build && npm run preview` and open http://localhost:4173.

### When to turn the grader on

Leave `VITE_RUNNER` unset whenever nobody needs code graded: demos, content review, design work. Set `VITE_RUNNER=http`, with `VITE_RUNNER_URL` pointing at the runner API, when someone needs to:
- submit a Proving Grounds challenge or an expedition stage and get a real verdict;
- have those passes count toward progress and the Marshal's Log;
- work on the runner or the grading tests themselves.

That needs Docker, the sandbox images and the runner API running. See [Grader modes](#grader-modes) below.

Two cautions:
- The runner executes learner code. Run it locally only with the sandbox images built. Don't expose it beyond your machine without the deployment set-up in [ADR 0001](docs/adr/0001-sandbox-isolation.md): the broker, a token and gVisor.
- `VITE_RUNNER=fake` is for development and tests only. Its verdicts are simulated and it never runs code, so don't use it for a demo where people would think their code was graded.

`VITE_` variables are read when the dev server starts or the build runs. After changing one, restart `npm run dev` or rebuild. If `VITE_RUNNER=http` is set without `VITE_RUNNER_URL`, the app falls back to no grader.

## Getting started

```bash
git clone https://github.com/solaranoir/faultline-frontier.git
cd faultline-frontier
mise install
npm ci
npm run dev
```

### Grader modes

Coding challenges submit to the runner API described in [`docs/code-runner-contract.md`](docs/code-runner-contract.md). The grader is chosen at build time:

| `VITE_RUNNER` | Behavior |
|---|---|
| unset (default) | The editor and drafts work. Submission is disabled, with an explanation. |
| `fake` | A simulated grader for development and tests. **It never executes code.** Add `# fake-verdict: timeout` (or any verdict) to preview outcomes. |
| `http` | The real runner API at `VITE_RUNNER_URL`. |

```bash
VITE_RUNNER=fake npm run dev
```

To grade for real, build the sandbox image and start the runner API (see [`services/runner/README.md`](services/runner/README.md)):

```bash
cd services/runner
docker build -f sandbox/Dockerfile -t faultline-runner-sandbox:py3.12 .
docker build -f sandbox-project/Dockerfile -t faultline-runner-sandbox-project:py3.12 .   # for expeditions
uv sync
uv run uvicorn faultline_runner.main:app --reload --port 8000
# in another terminal, from the repository root:
VITE_RUNNER=http VITE_RUNNER_URL=http://localhost:8000 npm run dev
```

### Run the full stack in containers

`compose.yaml` builds both sandbox images and runs the web app, the runner API, the sandbox broker (the only service with Docker access), and the learner log with its database (see [ADR 0001](docs/adr/0001-sandbox-isolation.md#deployment-the-sandbox-broker)):

```bash
docker compose up --build --wait
open http://localhost:8080
python3 deploy/smoke_test.py       # grades a challenge and expedition stage 1 end to end
python3 deploy/smoke_test_log.py   # pushes and pulls a record through the learner log
npx playwright test -c playwright.stack.config.ts   # syncs two browsers through the real log
docker compose down
```

| Variable | Default | Purpose |
|---|---|---|
| `FAULTLINE_RUNNER_URL` | `http://localhost:8000` | The runner API's URL as the browser sees it. Set at container start; no rebuild needed. |
| `FAULTLINE_WEB_ORIGIN` | `http://localhost:8080` | The web app's origin, allowed by the API's and the log's CORS. |
| `FAULTLINE_BROKER_TOKEN` | unset | Shared token between the API and broker. Set one outside local development. |
| `FAULTLINE_SANDBOX_RUNTIME` | unset (runc) | `runsc` in production, with gVisor installed on the host. |
| `FAULTLINE_LOG_URL` | `http://localhost:8200` | The learner log's URL as the browser sees it. Empty: no sync is offered. |
| `FAULTLINE_LOG_DB_PASSWORD` | `dev-only-password` | The log database's password. Set one outside local development. |
| `DOCKER_SOCKET_GID` | `0` | The Docker socket's group on Linux hosts (`stat -c %g /var/run/docker.sock`). |

The web app, API and log ports bind to `127.0.0.1`; the database and broker publish none. In production, put TLS in front of the web app and API.

## Checks

```bash
npm run lint
npx tsc -b
npm run test:run                    # unit and component tests (Vitest)
npm run build

npx playwright install chromium     # first time only
npm run test:e2e                    # learner journeys, labs, axe and 320px reflow on desktop and mobile

cd services/runner
uv run ruff check && uv run ruff format --check
uv run pytest                       # includes the Docker isolation suite when the image is built

cd services/log                     # needs PostgreSQL: see services/log/README.md
uv run ruff check && uv run pytest
```

CI (`.github/workflows/ci.yml`) runs all of these, plus the sandbox isolation suite and the expedition gate (every stage's reference, starting point and deliberately buggy variant, across seeds) under runc and gVisor, a dependency audit and image scan of the project image, the visual regression job, and the full stack in containers.

### Accessibility and quality (Phase 7)

`e2e/quality.spec.ts` adds the Phase 7 checks: axe at 360, 768, 1024 and 1440px in
both themes, the representative lessons, reduced motion, forced colours, text spacing,
200% zoom and a keyboard walkthrough. If another checkout already serves port 4173,
set `PLAYWRIGHT_PORT` to a free port.

### Visual regression

`e2e/visual.spec.ts` compares screenshots at 360, 768, 1024 and 1440px, in High Noon
and Midnight Watch, with the baselines committed in `e2e/__screenshots__/`. Rendering
differs between operating systems, so screenshots are taken only in the pinned
Playwright Docker image (`mcr.microsoft.com/playwright:v1.65.2-noble`, linux/amd64).
The CI `visual` job runs it; locally you need Docker.

```bash
npm run test:visual:docker                          # compare with the baselines
npm run test:visual:docker -- --update-snapshots    # rewrite the baselines
```

To update baselines after an intended visual change:

1. Rewrite them with the second command above, **or** download the `visual-baselines`
   artifact from the failed CI `visual` job (it regenerates every image after a
   failure) and copy its files into `e2e/__screenshots__/`.
2. Review the changed images in the diff, in both themes, before committing them.
3. When upgrading `@playwright/test`, change the image tag in
   `e2e/visual-docker.sh` and `.github/workflows/ci.yml` too, and regenerate.

The run seeds progress and the theme through `localStorage`, waits for fonts and
images, disables animations, hides the caret and masks the Monaco cursor.

## Project structure

```text
src/
├── components/   # UI: lessons, simulations, labs, quizzes, challenges, learning pages
├── content/      # Lessons, quizzes, simulations, challenges, labs, expeditions, reference; registry.ts defines the path; catalog.json and bodies.ts split it for the bundle
├── engine/       # Deterministic simulation engine and lab models (the Failure Range)
├── mastery/      # Evidence, concept mastery, mistakes and recommended practice (pure)
├── progress/     # Learner progress schema and local persistence
├── runner/       # Code-runner client: HTTP, simulated grader, polling
├── schemas/      # Zod schemas and TypeScript types
└── sync/         # Optional sync: records, merge rules, the log client
e2e/              # Playwright journeys and accessibility tests
services/runner/  # Runner API (FastAPI): grading, harness, sandbox images, challenge and expedition definitions and tests
services/log/     # Learner log API (FastAPI, PostgreSQL): optional sync
docs/
├── adr/          # Architecture decision records
├── design/       # Design playbook and the Phase 7.1–7.6 kits
└── code-runner-contract.md
```

## Development workflow

- `main` is the stable integration branch. Each roadmap phase has an integration branch (`phase_N/N.0`), and features are developed on `phase_N/N.x-short-name` branches.
- Every change goes through a pull request. Phase work is tracked on a GitHub tracking issue (for example #132 for Phase 4).
- Lab models, graded challenges and expedition stages ship with tests that pin their documented outcomes.

## Security

Learner code never runs inside the application or API process. Each submission or expedition verification runs in a fresh Docker container that has no network, a read-only root filesystem and a non-root user. It has CPU, memory, process and time limits, and no secrets or database access. Production uses gVisor. Expeditions use a second image with FastAPI and SQLite (hash-pinned and scanned in CI) under the same isolation; the API and the broker each check a workspace against the expedition's definition, and the definition, not the request, picks the image, tests and seed. The learner log is the only service that can reach its database, and stores no source code, IP addresses or user agents. See the [code-runner contract](docs/code-runner-contract.md) and [ADR 0001](docs/adr/0001-sandbox-isolation.md).

## Decisions

- [ADR 0001: Sandbox isolation](docs/adr/0001-sandbox-isolation.md)
- [ADR 0002: Interactive simulations](docs/adr/0002-interactive-simulations.md)
- [ADR 0003: Bounty Board](docs/adr/0003-bounty-board.md)
- [ADR 0004: Marshal's Log](docs/adr/0004-marshals-log.md)
- [ADR 0005: Frontier Expeditions](docs/adr/0005-frontier-expeditions.md)

Part of the Noir Forge project ecosystem.
