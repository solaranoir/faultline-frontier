# ⚡ Faultline Frontier

**Learn the systems. Break the systems. Build them better.**

Faultline Frontier is an interactive academy for Python backend engineering: distributed systems, concurrency, database correctness and failure recovery. The core loop is **Learn → Experiment → Code & Test → Track Mastery**. It is developed under **Noir Forge**.

## What's in it

| Area | What the learner gets |
|---|---|
| **Lessons** | 34 modules on a single learning path (`src/content/registry.ts`), each with a lesson, a guided simulation and a quiz. Lessons come from the original six-lesson tutorial and the Daily Engineering Brief editions. |
| **The Proving Grounds** | 15 graded Python challenges, plus 3 optional beginner warm-ups, in a Monaco editor. The runner API evaluates them with pytest (including hidden tests) inside a disposable, network-less sandbox. |
| **The Failure Range** | 5 deterministic fault-injection labs on a seeded virtual-time engine: timeouts and retries, lease expiry and fencing, checkpoint crashes, circuit-breaker recovery, and the last-item race. The same seed and settings always give the same run. |
| **Bounty Board** | One bounty a day (`/bounties`), chosen deterministically from 57 quizzes, challenges and labs the learner can already take on. Three ranks (Greenhorn, Deputy, Marshal), late claims within a week, and an exportable history. No streaks, countdowns or currency. |
| **Field Reference** | A glossary and pattern reference that links back into the lessons (`/reference`). |
| **Progress** | Lesson, simulation, quiz, challenge and lab progress, and bounty history, saved in the browser. |

## Roadmap

From [`docs/Faultline_Frontier_Feature_Roadmap.pdf`](docs/Faultline_Frontier_Feature_Roadmap.pdf):

| Phase | Feature | Status |
|---|---|---|
| 1 | Interactive Lesson Engine | ✅ Done |
| 2 | The Proving Grounds: secure, graded coding challenges | ✅ Done |
| 3 | The Failure Range: five repeatable fault-injection labs | ✅ Done (#126) |
| 4 | Bounty Board: daily challenges, prerequisites, progression, rewards, history | ✅ Done (#132) |
| 5 | Marshal's Log: attempts, mastery and recommendations that survive sessions | Planned (#173) |
| 6 | Frontier Expeditions: a multi-stage project with automated verification | Planned (#182) |

A separate visual and experience redesign (Phase 7, #81) is planned from the design kits in [`docs/design`](docs/design/README.md). The kits' folder numbers (`phase1`–`phase6`) are redesign sub-phases 7.1–7.6, not roadmap phases.

## Technology

- **Frontend:** React, TypeScript, Vite, Tailwind CSS 4, React Router, Monaco Editor, Zod
- **Runner API:** Python 3.12, FastAPI and uv ([`services/runner`](services/runner)), grading with pytest in Docker sandboxes (gVisor in production)
- **Quality:** Vitest and React Testing Library, Playwright with axe-core (desktop and mobile), ESLint, ruff and pytest, plus GitHub Actions CI
- **Tooling:** mise pins Node 22, Python 3.12 and uv (`mise.toml`)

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
uv sync
uv run uvicorn faultline_runner.main:app --reload --port 8000
# in another terminal, from the repository root:
VITE_RUNNER=http VITE_RUNNER_URL=http://localhost:8000 npm run dev
```

### Run the full stack in containers

`compose.yaml` runs the web app, the runner API and the sandbox broker, the only service with Docker access (see [ADR 0001](docs/adr/0001-sandbox-isolation.md#deployment-the-sandbox-broker)):

```bash
docker compose up --build --wait
open http://localhost:8080
python3 deploy/smoke_test.py   # grades a reference solution end to end
docker compose down
```

| Variable | Default | Purpose |
|---|---|---|
| `FAULTLINE_RUNNER_URL` | `http://localhost:8000` | The runner API's URL as the browser sees it. Set at container start; no rebuild needed. |
| `FAULTLINE_WEB_ORIGIN` | `http://localhost:8080` | The web app's origin, allowed by the API's CORS. |
| `FAULTLINE_BROKER_TOKEN` | unset | Shared token between the API and broker. Set one outside local development. |
| `FAULTLINE_SANDBOX_RUNTIME` | unset (runc) | `runsc` in production, with gVisor installed on the host. |
| `DOCKER_SOCKET_GID` | `0` | The Docker socket's group on Linux hosts (`stat -c %g /var/run/docker.sock`). |

Both ports bind to `127.0.0.1`. In production, put TLS in front of the web app and API.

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
```

CI (`.github/workflows/ci.yml`) runs all of these, plus the sandbox isolation suite under runc and gVisor.

## Project structure

```text
src/
├── components/   # UI: lessons, simulations, labs, quizzes, challenges, learning pages
├── content/      # Lessons, quizzes, simulations, challenges, labs, reference; registry.ts defines the path
├── engine/       # Deterministic simulation engine and lab models (the Failure Range)
├── progress/     # Learner progress schema and local persistence
├── runner/       # Code-runner client: HTTP, simulated grader, polling
└── schemas/      # Zod schemas and TypeScript types
e2e/              # Playwright journeys and accessibility tests
services/runner/  # Runner API (FastAPI): grading, harness, sandbox image, challenge tests
docs/
├── adr/          # Architecture decision records
├── design/       # Design playbook and the Phase 7.1–7.6 kits
└── code-runner-contract.md
```

## Development workflow

- `main` is the stable integration branch. Each roadmap phase has an integration branch (`phase_N/N.0`), and features are developed on `phase_N/N.x-short-name` branches.
- Every change goes through a pull request. Phase work is tracked on a GitHub tracking issue (for example #132 for Phase 4).
- Lab models and graded challenges ship with tests that pin their documented outcomes.

## Security

Learner code never runs inside the application or API process. Each submission runs in a fresh Docker container that has no network, a read-only root filesystem and a non-root user. It has CPU, memory, process and time limits, and no secrets or database access. Production uses gVisor. See the [code-runner contract](docs/code-runner-contract.md) and [ADR 0001](docs/adr/0001-sandbox-isolation.md).

## Decisions

- [ADR 0001: Sandbox isolation](docs/adr/0001-sandbox-isolation.md)
- [ADR 0002: Interactive simulations](docs/adr/0002-interactive-simulations.md)
- [ADR 0003: Bounty Board](docs/adr/0003-bounty-board.md)
- [ADR 0004: Marshal's Log](docs/adr/0004-marshals-log.md) (proposed)

Part of the Noir Forge project ecosystem.
