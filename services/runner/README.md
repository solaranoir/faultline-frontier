# Faultline Runner API

The code-runner service for The Proving Grounds. It implements
[`docs/code-runner-contract.md`](../../docs/code-runner-contract.md).

> **Status (Phase 2.3):** submissions run in an isolated Docker sandbox, one fresh
> container per run (no network, read-only root, non-root, resource limits). Production
> must use gVisor (`RUNNER_DOCKER_RUNTIME=runsc`) on a dedicated host; see
> [ADR 0001](../../docs/adr/0001-sandbox-isolation.md).

## Develop

Build the sandbox images once (and again after changing `harness/run.py`). The
second runs Frontier Expeditions (ADR 0005) and adds FastAPI, Starlette, Pydantic,
anyio and httpx2 from a hash-pinned lock (`sandbox-project/requirements.txt`):

```bash
cd services/runner
docker build -f sandbox/Dockerfile -t faultline-runner-sandbox:py3.12 .
docker build -f sandbox-project/Dockerfile -t faultline-runner-sandbox-project:py3.12 .
uv sync
uv run uvicorn faultline_runner.main:app --reload --port 8000
```

`GET /readyz` returns 503 until Docker and both images are available. To run without
Docker (no code is executed; every submission gets a canned result), set
`RUNNER_SANDBOX=fake`.

| Setting | Default | Purpose |
|---|---|---|
| `RUNNER_SANDBOX` | `docker` | `docker` or `fake` |
| `RUNNER_SANDBOX_IMAGE` | `faultline-runner-sandbox:py3.12` | Sandbox image for challenges |
| `RUNNER_SANDBOX_PROJECT_IMAGE` | `faultline-runner-sandbox-project:py3.12` | Sandbox image for expedition runs |
| `RUNNER_DOCKER_RUNTIME` | unset (runc) | `runsc` for gVisor |
| `RUNNER_DOCKER_BINARY` | `docker` | Docker CLI path |
| `RUNNER_SANDBOX_CPUS` | `1.0` | CPUs per container |

Behind a reverse proxy, start uvicorn with `--proxy-headers --forwarded-allow-ips=<proxy IP>`
so per-client rate limits see real client addresses.

Point the frontend at it:

```bash
VITE_RUNNER=http VITE_RUNNER_URL=http://localhost:8000 npm run dev
```

## Check

```bash
uv run ruff check && uv run ruff format --check
uv run pytest            # includes the Docker isolation suite if the image is built
uv run pytest -m docker  # only the isolation suite
RUNNER_DOCKER_RUNTIME=runsc uv run pytest -m docker  # under gVisor (Linux)
```

The isolation suite skips when Docker or the image is missing; CI sets
`RUNNER_REQUIRE_SANDBOX=1` so it fails instead.

## Layout

```text
src/faultline_runner/
├── main.py         # FastAPI app: routes, problem details, body limits, CORS
├── jobs.py         # Bounded queue and worker pool
├── rate_limit.py   # Per-client submission limits
├── sandbox.py      # Sandbox protocol (trust boundary) and FakeSandbox
├── sandbox_docker.py # Docker supervisor: flags, deadline, cleanup
├── sandbox_broker.py # Broker wire format and the API's client (RUNNER_SANDBOX=broker)
├── broker.py       # Sandbox broker app: the only deployed process with Docker access
├── grading.py      # Untrusted sandbox artifacts → trusted verdict
├── models.py       # Wire models (mirror of src/schemas/code-runner.ts)
├── contract.py     # Generates contract/*.json fixtures for the frontend
├── challenges/     # Authoritative tests, points, limits, starter code
└── harness/run.py  # Runs INSIDE the sandbox: compile, pytest, JSONL results
```

## Trust boundaries

- The API treats `source` as opaque text and sends it to the container over stdin.
  Only `sandbox_docker.py` starts processes, and only the Docker CLI, without a shell. `tests/test_boundaries.py` and ruff's
  bandit rules fail the build if API modules call `exec`/`eval`/`compile` or import
  `subprocess`, `importlib`, `pickle`, and similar.
- In containers (`compose.yaml`, `deploy/Dockerfile`), the API has no Docker CLI or socket.
  It sends `{challengeId, source}` to the sandbox broker, which uses its own challenge
  definitions and the same supervisor. See ADR 0001, "Deployment: the sandbox broker".
- Only `harness/` and `challenges/tests_*.py` run learner code, and only inside a sandbox.
- Grading trusts nothing from the sandbox. Points come from `challenges/`, unknown
  tests are ignored, missing tests fail, hidden-test messages are dropped, and output
  is stripped of control characters and truncated. Learner prints are redirected away
  from the results channel inside the container.

## Adding a challenge

1. Add `challenges/starter_<name>.py` and `challenges/tests_<name>.py` (test functions
   named `test_<testId>`), plus `tests/reference_solutions/<name>.py`.
2. Register it in `challenges/__init__.py`.
3. Add the frontend copy in `src/content/challenges/` with identical starter code, tests, and limits.
4. Run `uv run python -m faultline_runner.contract` and commit `contract/`.
   The frontend test `src/schemas/runner-contract.test.ts` fails if the two copies drift.
