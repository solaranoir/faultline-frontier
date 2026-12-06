
# ⚡ Faultline Frontier

**Learn the systems. Break the systems. Build them better.**

Faultline Frontier is an interactive learning platform for Python backend engineering, distributed systems, concurrency, and reliability testing.

Developed under **Noir Forge**, the project combines short lessons, failure simulations, knowledge checks, and hands-on Python challenges.

## Features

### Phase 1: Learning Foundation

- Reusable lesson content schemas
- Interactive simulation definitions
- Quiz and assessment schemas
- Python coding challenge definitions
- Runtime content validation with Zod
- React + TypeScript frontend
- Lesson catalog with six core lessons and two capstone labs
- Persistent local learner progress (Marshal's Log)
- Automated testing with Vitest
- Playwright smoke tests and axe accessibility checks (desktop and mobile)

### Phase 2: The Proving Grounds (in progress)

- Monaco-based challenge workspace with local drafts
- Runner client implementing the code-runner contract, with a simulated grader for development

### Planned Features

- **The Failure Range:** Interactive distributed failure simulations
- **The Proving Grounds:** Python coding challenges evaluated with pytest
- **Bounty Board:** Daily engineering challenges
- **Marshal's Log:** Learning progress and completion history
- **Frontier Expeditions:** Multi-stage backend engineering projects

## Technology Stack

- React + TypeScript
- Vite
- Tailwind CSS
- Vitest + React Testing Library
- Playwright + axe-core
- Zod
- ESLint
- Node.js managed with mise

Backend: the code-runner API in [`services/runner`](services/runner) (FastAPI, Python 3.12).
Planned: PostgreSQL and isolated Python execution sandboxes.

## Getting Started

### Prerequisites

- Git
- mise (recommended)
- Node.js and npm

### Installation

```bash
git clone https://github.com/YOUR_USERNAME/faultline-frontier.git
cd faultline-frontier

mise install
npm ci
```

### Start Development Server

```bash
npm run dev
```

### Grader Modes (The Proving Grounds)

Coding challenges submit to the runner API described in
[`docs/code-runner-contract.md`](docs/code-runner-contract.md). The grader is chosen at build time:

| `VITE_RUNNER` | Behavior |
|---|---|
| unset (default) | Editor and drafts work; submission is disabled with an explanation |
| `fake` | Simulated grader for development and tests. **Never executes code.** Add `# fake-verdict: timeout` (or any verdict) to preview outcomes |
| `http` | Real runner API at `VITE_RUNNER_URL` |

```bash
VITE_RUNNER=fake npm run dev
```

### Run Tests

```bash
npm run test:run   # unit and component tests (Vitest)
```

### Run Smoke and Accessibility Tests

The end-to-end suite builds the production bundle, serves it with `vite preview`,
and runs every learner journey plus WCAG 2.2 AA axe scans on desktop and mobile viewports.

```bash
npx playwright install chromium   # first time only
npm run test:e2e
npm run test:e2e:ui               # interactive debugging
```

`e2e/quality.spec.ts` adds the Phase 7 checks: axe at 360, 768, 1024 and 1440px in
both themes, the representative lessons, reduced motion, forced colours, text spacing,
200% zoom and a keyboard walkthrough. If another checkout already serves port 4173,
set `PLAYWRIGHT_PORT` to a free port.

### Visual Regression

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

### Lint and Build

```bash
npm run lint
npm run build
```

## Project Structure

```text
src/
e2e/               # Playwright smoke and accessibility tests
src/
├── components/    # Reusable UI components
├── content/       # Lessons and learning materials; registry.ts defines the trail
├── progress/      # Learner progress state and local persistence
├── runner/        # Code-runner client: HTTP, simulated grader, polling
services/
└── runner/        # Code-runner API (FastAPI): grading, harness, challenge tests
├── schemas/       # Zod validation and TypeScript types
├── test/          # Test configuration
└── App.tsx
```

## Development Workflow

- `main`: Stable integration branch
- `phase_1/1.0`: Initial foundation
- `phase_1/1.1-lesson-viewer`: Reusable lesson viewer
- Subsequent branches: Focused features and improvements

All feature branches should be reviewed through pull requests before merging into `main`.

## Roadmap

See `docs/Faultline_Frontier_Feature_Roadmap.pdf` for the development roadmap.

## Security

Future Python coding challenges will execute in isolated environments with resource limits and restricted access.

Submitted code must never execute directly within the application server. The runner API, sandbox requirements, and threat model are specified in [`docs/code-runner-contract.md`](docs/code-runner-contract.md). Each submission runs in a fresh, network-less, unprivileged Docker container (gVisor in production); see [ADR 0001](docs/adr/0001-sandbox-isolation.md).

## Project Status

**Phase 1: In development**

Part of the Noir Forge project ecosystem.

