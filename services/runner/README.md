# Faultline Runner API

The code-runner service for The Proving Grounds. It implements
[`docs/code-runner-contract.md`](../../docs/code-runner-contract.md).

> **Status (Phase 2.2):** the API, grading pipeline, harness, and challenge tests are
> complete. The only sandbox is `FakeSandbox`, which **never executes code**. The
> isolated sandbox (Docker/gVisor) arrives in Phase 2.3. Until then, do not expose this
> service as a real grader.

## Develop

```bash
cd services/runner
uv sync
uv run uvicorn faultline_runner.main:app --reload --port 8000
```

Point the frontend at it:

```bash
VITE_RUNNER=http VITE_RUNNER_URL=http://localhost:8000 npm run dev
```

## Check

```bash
uv run ruff check && uv run ruff format --check
uv run pytest
```

## Layout

```text
src/faultline_runner/
├── main.py         # FastAPI app: routes, problem details, body limits, CORS
├── jobs.py         # Bounded queue and worker pool
├── rate_limit.py   # Per-client submission limits
├── sandbox.py      # Sandbox protocol (trust boundary) and FakeSandbox
├── grading.py      # Untrusted sandbox artifacts → trusted verdict
├── models.py       # Wire models (mirror of src/schemas/code-runner.ts)
├── contract.py     # Generates contract/*.json fixtures for the frontend
├── challenges/     # Authoritative tests, points, limits, starter code
└── harness/run.py  # Runs INSIDE the sandbox: compile, pytest, JSONL results
```

## Trust boundaries

- The API treats `source` as opaque text. `tests/test_boundaries.py` and ruff's
  bandit rules fail the build if API modules call `exec`/`eval`/`compile` or import
  `subprocess`, `importlib`, `pickle`, and similar.
- Only `harness/` and `challenges/tests_*.py` run learner code, and only inside a sandbox.
- Grading trusts nothing from the sandbox. Points come from `challenges/`, unknown
  tests are ignored, missing tests fail, hidden-test messages are dropped, and output
  is stripped of control characters and truncated. Results printed to stdout are ignored.

## Adding a challenge

1. Add `challenges/starter_<name>.py` and `challenges/tests_<name>.py` (test functions
   named `test_<testId>`), plus `tests/reference_solutions/<name>.py`.
2. Register it in `challenges/__init__.py`.
3. Add the frontend copy in `src/content/challenges/` with identical starter code, tests, and limits.
4. Run `uv run python -m faultline_runner.contract` and commit `contract/`.
   The frontend test `src/schemas/runner-contract.test.ts` fails if the two copies drift.
