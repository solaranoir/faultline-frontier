# Code Runner: API Contract and Trust Boundaries

**Status:** Draft for Phase 2 (The Proving Grounds) · **Owner:** Faultline Frontier

This document defines how the frontend submits learner Python code for grading,
what the API returns, and where trust boundaries sit. The wire format is
implemented as zod schemas in [`src/schemas/code-runner.ts`](../src/schemas/code-runner.ts);
if this document and the schemas disagree, fix one of them in the same PR.

The one rule that does not bend, from the roadmap's security gate:

> **Never run learner-submitted Python inside the FastAPI process.** Use unprivileged
> isolated sandboxes with resource limits, network restrictions, execution timeouts,
> and no application secrets or database access.

---

## 1. Components

```text
┌───────────────┐  HTTPS   ┌──────────────────┐  job   ┌───────────────────┐  spawn  ┌──────────────────────┐
│ Browser (SPA) │ ───────► │ Runner API       │ ─────► │ Runner supervisor │ ──────► │ Sandbox (one per run)│
│ untrusted     │ ◄─────── │ FastAPI          │ ◄───── │ trusted, no DB    │ ◄────── │ UNTRUSTED            │
└───────────────┘  JSON    │ trusted          │ result │                   │ results │ learner code + pytest│
                           │ owns challenges, │        │ enforces limits,  │  file   │ no network, no       │
                           │ tests, results   │        │ kills on timeout  │         │ secrets, ephemeral   │
                           └──────────────────┘        └───────────────────┘         └──────────────────────┘
```

| Component | Trust | Holds | Must never |
|---|---|---|---|
| Browser | Untrusted | Starter code, public test descriptions | Be the source of limits, tests, or scores |
| Runner API | Trusted | Challenge definitions, test code, submissions, rate limits | Import, `exec`, or `eval` learner code |
| Supervisor | Trusted | Sandbox lifecycle, limit enforcement | Pass secrets or credentials into a sandbox |
| Sandbox | **Untrusted** | One submission's source, the challenge's tests | Reach the network, the database, or another sandbox |

In the MVP, the API and supervisor may be one deployable, as long as the sandbox is a
separate, isolated process tree. A Redis-backed queue between them is added when
execution volume warrants it (roadmap). The HTTP contract below does not change when
that happens, which is why it is asynchronous from day one.

---

## 2. HTTP API

Base path: `/v1`. Request and response bodies are JSON (`application/json`);
errors are RFC 9457 problem details (`application/problem+json`).

### 2.1 `POST /v1/submissions`

Submit source code for a challenge.

```json
{
  "challengeId": "challenge-stale-marshal",
  "source": "from threading import Lock\n\nclass FencedStateStore:\n    ..."
}
```

- The body contains **only** `challengeId` and `source`. Unknown fields are rejected
  (`400 invalid-request`). In particular, the client cannot send time limits,
  memory limits, test selections, or test code.
- `source` is at most **64 KiB of UTF-8** (`413 source-too-large`).
- `challengeId` must name a published challenge (`404 unknown-challenge`).

**Response `202 Accepted`**, with a `Location: /v1/submissions/{submissionId}` header:

```json
{
  "submissionId": "5f0c6a3e-9c1f-4d61-8f3e-2b7a1c9d4e10",
  "challengeId": "challenge-stale-marshal",
  "createdAt": "2026-12-03T18:00:00.000Z",
  "status": "queued"
}
```

### 2.2 `GET /v1/submissions/{submissionId}`

Poll for the result. Returns `200` with a pending body (`status: "queued" | "running"`)
or a completed body:

```json
{
  "submissionId": "5f0c6a3e-9c1f-4d61-8f3e-2b7a1c9d4e10",
  "challengeId": "challenge-stale-marshal",
  "createdAt": "2026-12-03T18:00:00.000Z",
  "completedAt": "2026-12-03T18:00:02.000Z",
  "status": "completed",
  "verdict": "rejected",
  "score": 50,
  "pointsEarned": 10,
  "pointsPossible": 20,
  "tests": [
    {
      "testId": "fenced_store_initial_write",
      "visibility": "public",
      "outcome": "passed",
      "pointsEarned": 10,
      "pointsPossible": 10,
      "durationMs": 3
    },
    {
      "testId": "fenced_store_concurrent_writes",
      "visibility": "hidden",
      "outcome": "failed",
      "pointsEarned": 0,
      "pointsPossible": 10
    }
  ],
  "output": { "stdout": "", "stderr": "", "truncated": false },
  "limits": { "timeLimitSeconds": 5, "memoryLimitMb": 128 }
}
```

**Polling:** clients poll every 500 ms for the first 5 seconds, then back off to
every 2 seconds, and give up after 60 seconds with a "still running, check back"
message. A later phase may add Server-Sent Events; polling remains supported.

### 2.3 Verdicts

| Verdict | Meaning | Tests reported | Counts as an attempt |
|---|---|---|---|
| `accepted` | Every test passed | All | Yes |
| `rejected` | Ran to completion; at least one test failed | All | Yes |
| `syntax_error` | Source did not compile; no tests ran | None | Yes |
| `timeout` | Wall-clock or CPU limit exceeded; sandbox killed | Those finished before the kill | Yes |
| `memory_limit` | Memory limit exceeded; sandbox killed | Those finished before the kill | Yes |
| `runtime_error` | Abnormal exit outside a test (import-time exception, `sys.exit`, crash) | Those finished | Yes |
| `internal_error` | Platform failure (sandbox could not start, results unreadable) | None | **No**; score is 0 and the UI says to retry |

Schema-enforced invariants: `accepted` requires at least one test and every test
`passed`; `internal_error` always has `score: 0`; points earned never exceed points possible.

### 2.4 Errors

| Status | `type` | When |
|---|---|---|
| 400 | `invalid-request` | Malformed JSON, missing or unknown fields |
| 404 | `unknown-challenge` | `challengeId` is not a published challenge |
| 404 | `not-found` | Unknown `submissionId` |
| 413 | `source-too-large` | Source over 64 KiB |
| 429 | `rate-limited` | Too many submissions; `retryAfterSeconds` and `Retry-After` set |
| 503 | `service-unavailable` | Queue full or runners unavailable; `retryAfterSeconds` set |

Starting rate limit: **6 submissions per minute and 1 in flight per client**. Before
accounts exist, "client" means the connecting IP address. A cookie would be trivial
for an abuser to discard, so it adds nothing as a limiter. Behind a reverse proxy, the
runner must be configured to trust the proxy's forwarded-for header (Phase 2.3).

---

## 3. Grading

1. The API looks up the challenge server-side: test file, points per test, visibility,
   `timeLimitSeconds`, `memoryLimitMb`, and Python version. The frontend's copy of a
   challenge (`src/content/challenges/*`) is **display-only**.
2. The supervisor starts a fresh sandbox and sends the learner's source and the
   challenge's test module to the grading harness as JSON on **stdin**. Nothing is
   mounted from the host ([ADR 0001](adr/0001-sandbox-isolation.md)).
3. The harness saves the container's stdout as the **results channel**, redirects file
   descriptors 1 and 2 to files in the sandbox's tmpfs, and only then runs pytest with a
   plugin that writes one JSON record per test (id, outcome, duration, sanitized message).
   Learner output is reported afterwards as a single `output` event.
4. The supervisor reads the results channel (capped at 1 MiB) until the sandbox exits or
   is killed, then destroys the sandbox. Tests that finished before a kill still count;
   learner output from a killed run is lost.
5. The API validates the results against the expected test ids, **computes points and
   the verdict itself** from the server-side challenge definition, and stores the
   submission. Results naming unknown tests, or missing expected tests, are graded as
   `failed` for those tests; malformed results produce `internal_error`.

### Feedback rules

- **Public tests** return the assertion message or a sanitized traceback: sandbox paths
  replaced with `solution.py`, harness frames removed, truncated to 16 KiB.
- **Hidden tests** return outcome and points only, never a message, so failures do
  not leak inputs or expected values. The schema rejects a hidden result with a `message`.
- **stdout/stderr** are captured, truncated to 16 KiB each, and rendered by the UI as
  plain text. They are never interpreted as HTML or Markdown.
- `syntax_error` includes the compiler's message and line number in `message`.

---

## 4. Sandbox requirements

Each requirement must have an automated test in the Phase 2 runner suite (see section 6).

| Requirement | Default | Notes |
|---|---|---|
| One sandbox per submission, destroyed after | — | No reuse, no shared filesystem between runs |
| Unprivileged user | non-root UID, no capabilities | `no_new_privs` set |
| No network | no interfaces except loopback | DNS and outbound connects fail |
| Wall-clock timeout | challenge `timeLimitSeconds` + 2 s startup grace (configurable) | Supervisor runs `docker kill` |
| CPU time limit | `timeLimitSeconds` + 1 s soft, + 2 s hard | SIGXCPU maps to `timeout` |
| Memory limit | challenge `memoryLimitMb` | cgroup limit; OOM kill maps to `memory_limit` |
| Process limit | 64 PIDs | Stops fork bombs; challenges may use threads |
| Filesystem | read-only root; writable tmpfs work dir ≤ 16 MiB | No host mounts |
| Output limit | 16 KiB stdout + 16 KiB stderr kept; stream capped at 1 MiB | Excess is discarded, process may be killed |
| Environment | allowlist: `PATH`, `HOME`, `TMPDIR`, `LANG`, `PYTHONHASHSEED`, `PYTHONDONTWRITEBYTECODE`, `PYTHONUNBUFFERED` (plus `PYTEST_VERSION`, set by pytest) | No secrets, tokens, or service URLs |
| Python | version pinned per challenge (`pythonVersion`, currently 3.12) | Image includes only the standard library and pytest |
| Syscall filtering | Docker's default seccomp profile, plus gVisor in production | See ADR 0001 |

Decided in [ADR 0001](adr/0001-sandbox-isolation.md): hardened Docker flags everywhere,
under gVisor (`runsc`) in production. A plain Docker container with default settings
does **not** meet these requirements; the flags are what do.
`services/runner/tests/test_sandbox_isolation.py` verifies each row, and CI runs it
under both `runc` and `runsc`.

---

## 5. Threat model

**What we protect:** the API, database, and secrets; other learners' submissions;
availability of the runner; and the hidden tests' inputs (best effort, see below).

| Threat | Example | Mitigation |
|---|---|---|
| Code execution in the API | `source` is imported or `exec`ed by FastAPI | Forbidden by design; the API treats `source` as opaque bytes. A lint rule plus a test asserts the API never imports the solution. |
| Escape to the host | Kernel exploit, mounted Docker socket | Isolation layer (section 4), no host mounts, patched base images |
| Data exfiltration | Read env vars or call an internal service | Empty environment, no network |
| Resource exhaustion | `while True`, fork bomb, huge allocation, gigabytes of output | Wall-clock, CPU, memory, PID, and output limits; per-client rate limits |
| Cross-submission interference | Leave a file for the next run | Fresh sandbox per submission |
| Malicious output | Print `<script>` or ANSI escapes | Output is truncated and rendered as plain text |
| Forged results | Print fake JSON that looks like a passing report | Learner fds 1 and 2 are redirected before learner code runs, so prints never reach the results channel |
| Tampering inside the sandbox | Monkeypatch pytest, overwrite the results file, read the hidden test file | **Accepted risk** (below) |
| Abuse of the API | Floods of submissions | Rate limits, queue depth limit returning `503` |

### Accepted risk: grading inside the sandbox is not tamper-proof

Learner code and the pytest harness run in the same sandbox, so determined learner code
can interfere with grading. It can patch pytest, rewrite the results file, or read the
hidden test module from disk. This affects **only that learner's own score** and cannot
reach the platform or other learners. For an MVP learning platform this is acceptable:

- Hidden tests are a **deterrent against overfitting**, not a secret. Never put anything
  confidential in a test file.
- Scores are learning signals, not credentials. If they ever gate something of value,
  move hidden-test execution to a second sandbox that imports the learner's module
  through a narrow interface. This needs its own design doc.

---

## 6. Verification plan for Phase 2

The runner is not done until an automated suite proves the boundaries:

- Each verdict in section 2.3 is produced by a fixture submission (for example `while True: pass` gives `timeout`).
- Network access fails (`socket.create_connection(("1.1.1.1", 53))` raises).
- `os.environ` contains only the allowlisted variables.
- A fork bomb and a 2 GiB allocation are contained, and later submissions still succeed.
- 10 MiB of output is truncated, and the API stays responsive.
- A file written by one submission is absent in the next.
- Printing fake results JSON to stdout does not change the verdict.
- Hidden test results never include a `message`.
- Every API response validates against `src/schemas/code-runner.ts` (contract test shared with the frontend).

---

## 7. Decisions deferred to Phase 2

| Decision | Options | Leaning |
|---|---|---|
| Isolation technology | gVisor (`runsc`), Firecracker microVMs, nsjail | **Decided** in ADR 0001: hardened Docker, gVisor in production |
| Queue | In-process worker pool vs Redis + worker processes | In-process pool for MVP, Redis when concurrency demands it (roadmap) |
| Result delivery | Polling vs SSE | Polling (this contract); SSE as an optional addition |
| Identity | Anonymous session vs accounts | Anonymous session until Marshal's Log moves server-side (Phase 5) |
| Submission retention | How long to keep source and output | The 2.2 API keeps graded results in memory and discards source after grading. Revisit with PostgreSQL. |

Record each decision as a short ADR in `docs/adr/` when it is made.

---

## 8. Expedition runs *(ADR 0005; implemented in #176)*

Frontier Expeditions (roadmap Phase 6) are multi-stage projects of several files.
They use their own endpoint and a second sandbox image; challenges are unchanged.

### 8.1 `POST /v1/expedition-runs`

```json
{
  "expeditionId": "expedition-land-office",
  "stageId": "stage-2-ledger",
  "files": {
    "app/api.py": "from fastapi import FastAPI\n...",
    "app/store.py": "import sqlite3\n..."
  }
}
```

- The body contains **only** these three fields; unknown fields are rejected.
- `files` holds **only the stage's editable files**, by their exact paths from the
  definition. Any other path (including `..`, absolute paths, read-only files and new
  files) is rejected with `422` (`invalid-workspace`) before anything is queued, as
  are an unknown expedition or stage, non-UTF-8 content, more than 12 files, a file
  over 64 KiB, or more than 200 KiB in all. A body that isn't JSON, or has unknown
  fields, is `400` (`invalid-request`) as for submissions.
- Editable files left out keep their starter content.
- Read-only files (fixtures, `conftest.py`, the `faults` module) and every test come
  from the server's definition, never from the request.
- `202` with the pending run (`runId`, `expeditionId`, `stageId`, `expeditionVersion`,
  `createdAt`, `status: "queued"`) and a `Location` header; `429` over 6 runs a
  minute, or while the learner already has a run in flight. Expedition runs and
  submissions have separate budgets.

### 8.2 `GET /v1/expedition-runs/{runId}`

Polled exactly like submissions (§2.2). The completed body has the same shape as a
submission's, with the expedition and stage in place of `challengeId`, and each test
naming the stage that introduced it:

```json
{
  "runId": "1b6f…",
  "expeditionId": "expedition-land-office",
  "stageId": "stage-2-ledger",
  "expeditionVersion": 1,
  "status": "completed",
  "verdict": "rejected",
  "tests": [
    { "testId": "office_files_a_claim", "stageId": "stage-1-office", "visibility": "public", "outcome": "passed" },
    { "testId": "ledger_one_owner_per_plot", "stageId": "stage-2-ledger", "visibility": "public", "outcome": "failed" }
  ],
  "output": { "stdout": "", "stderr": "", "truncated": false },
  "limits": { "timeLimitSeconds": 20, "memoryLimitMb": 256 }
}
```

- A run of stage N reports every test of stages 1 to N. `verdict` is `accepted` only
  if all of them pass.
- Expedition tests carry no points; stages are passed or not.

### 8.3 Sandbox for expedition runs

| | Challenges (§4) | Expedition runs |
|---|---|---|
| Image | `python` (pytest only) | `project` (adds FastAPI, httpx, anyio, pinned with hashes) |
| Chosen by | the definition | the definition; the broker allowlists only these two |
| Wall clock / memory | 5 s / 128 MiB | 20 s / 256 MiB |
| `/tmp` | 16 MiB | 32 MiB (holds the workspace and the run's SQLite file) |
| Everything else | unchanged: no network, read-only root, no capabilities, pids 64, no secrets, runsc in production |

The harness writes every file under `/tmp/work` and the tests under `/tmp/tests`,
checking each path again itself, puts the tests' directory first on `sys.path` so
learner files can't shadow them, and runs the cumulative test modules. The FastAPI
app is exercised in process (Starlette's `TestClient`, over httpx2); no test opens a
port. Tracebacks show paths relative to those directories (`app/main.py`).

Each run also carries the expedition's fixed scenario seed (`FRONTIER_SEED` in the
sandbox), so verifying again replays the same faults and interleavings (ADR 0005 §8).
Tests may import the expedition's read-only `support_*.py` modules.

In a container deployment the API sends `{expeditionId, stageId, files}` to the
broker's `POST /v1/project-runs`; the broker validates the workspace again against
its own copy of the definition, which also chooses the image.
The accepted risk in §5 applies unchanged: an expedition's grade is a learning
signal for that learner only.
