# ADR 0005: Frontier Expeditions

- **Status:** Accepted (2026-12-06, PR #196)
- **Date:** 2026-12-06
- **Context:** Roadmap Phase 6, Frontier Expeditions (tracker #182). Story 6.1, the architecture gate (#174).
- **Decisions confirmed on #174:** 2026-12-06. Decisions 1 to 5 as proposed; 6 and 7 with the
  amendments marked below.

The roadmap: "Guided multi-stage project combining FastAPI, concurrency, database
correctness and failure recovery." **Deliverable:** one end-to-end engineering
expedition with automated verification. **Release gate:** the multi-stage project
passes automated verification. Its security gate still applies in full: learner code
never runs in the API process, and sandboxes get no network, secrets or database
access (ADR 0001).

Each decision is labelled with where it comes from: **roadmap**, **ADR 0001**,
**ADR 0004**, **7.5** or **7.6** (the redesign kits), or **new**.

## 1. What today's platform can't do (audit)

| Area | Today | Needed |
|---|---|---|
| Submission | One `source` string per challenge, written to `solution.py` (`harness/run.py`) | Several named files, some supplied by the expedition and read-only |
| Sandbox image | `faultline-runner-sandbox:py3.12`: Python and pytest only (`sandbox/Dockerfile`) | FastAPI, httpx and anyio, baked in (the sandbox has no network) |
| Limits | 5 s per challenge, 128 MiB, 64 pids, 16 MiB tmpfs (`sandbox_docker.py`) | Room for an app, a SQLite file and concurrent tests |
| Structure | One challenge, one verdict | Ordered stages; later stages must not break earlier ones |
| Broker | Runs one image, set by `BROKER_SANDBOX_IMAGE` (#141) | An allowlist of exactly two images, chosen by the definition |
| Naming | 7.5 plans five "Expeditions": routes through existing lessons (#112, design kit `docs/design/phase5/expeditions/`) | One meaning per word |

7.5's expeditions exist only in the design kit; no shipped code or route uses the
word (checked on `phase_7/7.0`), so renaming either side is cheap today.

## 2. Naming *(roadmap, 7.5; decision 1)*

**Decision (#174).** "**Frontier Expedition**" names the roadmap's multi-stage project.
7.5's lesson routes become "**Trails**": they are already presented by the "Trail
Guide", and "trail" is what the app calls the lesson path today. 7.6's planned
"expedition adapter" and seals (#117) become trail ones.

- Alternative: keep "Expeditions" for 7.5 and call this a "**Frontier Contract**" or
  "**Claim**". Rejected in the proposal only because the roadmap names the phase
  "Frontier Expeditions".
- Either way, #112 and #117 get a note recording the decision.

## 3. Submission: a workspace of named files *(ADR 0001 + new; decision 2)*

**Decision (#174).** The learner edits a small workspace. The browser sends only the files
it may edit; the API fills in the rest from the definition.

```json
POST /v1/expedition-runs
{
  "expeditionId": "expedition-land-office",
  "stageId": "stage-2-ledger",
  "files": { "app/store.py": "...", "app/api.py": "..." }
}
```

- **Validated before any container starts** (rejected with 422): unknown expedition
  or stage; a path that isn't one of the stage's editable files (so no `..`, absolute
  paths or new files); non-UTF-8 content; over the caps in §7. Read-only files are
  never taken from the request: the API writes the definition's copy.
- **Into the sandbox** as one JSON document on stdin, as today: every file (editable
  and read-only), the stage's cumulative test modules, and the test IDs to report.
  Still no host mounts, and hidden tests never pass through the browser.
- **Results** keep today's per-test shape, plus a `stageId` on each test, so the
  workspace can show which stage a regression belongs to.
- Asynchronous like submissions: `POST` returns a job, `GET /v1/expedition-runs/{id}`
  polls. The runner stays stateless: no learner files are kept after a run.

## 4. Database: SQLite in the sandbox *(roadmap security gate; decision 3)*

**Decision (#174).** "Database correctness" is taught with SQLite from the standard library:
one fresh database file per run, under `/tmp` inside the sandbox, created by the
expedition's read-only fixtures.

- The roadmap forbids database access from sandboxes, so a real PostgreSQL server
  is out. The learner log's PostgreSQL (ADR 0004) is never reachable from a sandbox
  either (it sits on its own internal network).
- SQLite does model what the expedition teaches: transactions and rollback,
  constraints (`UNIQUE`, `CHECK`, foreign keys), idempotency keys, `BEGIN IMMEDIATE`
  and lock contention between connections, and crash-consistency of a committed write.
- What it doesn't model (MVCC isolation levels, `SELECT … FOR UPDATE`) is named in the
  briefing, so nothing is taught that only holds for SQLite.

## 5. The project image *(ADR 0001 + new; decision 4)*

**Decision (#174).** A second sandbox image, `faultline-runner-sandbox-project:py3.12`.

- Same digest-pinned `python:3.12-slim` base, same non-root user (10001), entrypoint
  and harness as the current image. Adds FastAPI (with Starlette and Pydantic), httpx
  and anyio, installed from a lock file with hashes (`pip install --require-hashes
  --no-deps`). Nothing else. *(#176: the httpx is httpx2, which Starlette's
  `TestClient` uses, at the runner's own locked versions.)*
- Run with exactly the same isolation flags (`--network none`, read-only root, all
  capabilities dropped, `no-new-privileges`, pids, memory, CPU and file-size limits)
  and runsc in production.
- **Selected by the definition, never the request.** The broker and the Docker
  supervisor allowlist two images by name, `python` and `project`, and map each to a
  configured image. A request can't name an image.
- **Tests never open a real port.** The expedition's fixtures use FastAPI's
  in-process transport (`httpx.ASGITransport` / `TestClient`). A learner who binds a
  socket anyway can only reach the container's own loopback, since there is no
  network interface.

### Threat model (changes from ADR 0001)
| Threat | Mitigation |
|---|---|
| Larger dependency surface in the sandbox | Pinned versions with hashes; CI scans the image (`pip-audit` on the lock, an image vulnerability scan) and fails on high-severity findings with a fix; the image is rebuilt deliberately, not on every build |
| A dependency phones home or downloads | No network in the sandbox; the isolation suite checks it against the project image |
| Path tricks in the workspace | Only the stage's known editable paths are accepted (§3); files are written by the harness under `/tmp/work`, never by path joins on request data in trusted code |
| Read-only fixtures or tests replaced | Taken from the definition, never the request; tests run from a copy the learner's files can't shadow (the harness puts tests first on `sys.path`, and `conftest.py` is read-only) |
| Resource exhaustion from servers, threads or SQLite | Limits in §7, enforced by the supervisor; output flood caps unchanged |
| Secrets | None in the image or environment; the isolation suite checks `env` |

## 6. Stages *(roadmap + new; decision 5)*

**Decision (#174).** One expedition of **four stages**, each adding tests. Verifying stage N
runs the tests of stages 1 to N, so a regression in earlier work shows up where it
happened.

- A stage is **passed** when a verification of it passes. The expedition is
  **complete** when the final stage's verification passes: that is the roadmap's
  "automated verification".
- Nothing locks (7.6, ADR 0004): every stage is readable, and a learner can verify
  any stage at any time; jumping ahead just means earlier stages' tests fail too.
  The workspace recommends the next stage.
- Learner files carry over between stages: a stage can introduce new editable files
  and new read-only fixtures, but never replaces the learner's existing files.

### The proposed expedition: *The Land Office Rush*
Prospectors file claims on plots of land through a small HTTP service.

| Stage | Adds | Teaches |
|---|---|---|
| 1. Open the office | FastAPI endpoints to file and look up a claim, with request validation and clear errors | FastAPI, contracts, status codes |
| 2. Keep the ledger | Claims in SQLite, one owner per plot, an idempotency key per filing | Transactions, constraints, idempotent retries |
| 3. The rush | Many filings at once, from threads and from async tasks | Contention, `BEGIN IMMEDIATE`, bounded concurrency, no lost or double claims |
| 4. After the fire | Faults injected between steps: a crash after the debit, a timeout after commit, a retried request | Recovery, an outbox or journal, reconciliation, honest status codes |

*As built (#178):*
- **Stage 4's fee.** It's paid at a read-only "Territorial Bank" (`app/bank.py`) that keeps its own books in a separate SQLite file. The fee can therefore never share the claim's transaction, the same as with a real payment provider, and the stage has to be solved with idempotent references, a journal and `reconcile()`. A single transaction isn't enough.
- **Stage 3's rush** uses #179's read-before-write barrier. A ledger whose transaction starts with a plain `BEGIN` therefore fails with "database is locked" on every run, and `BEGIN IMMEDIATE` passes on every run.
- **Stage 2's one-owner rule** is checked by reading the schema (`PRAGMA index_list`), so it has to hold in the database itself, not just in code.
- **The CI gate** (`tests/test_expedition_gate.py`) proves the design:
  - each stage's starting point fails exactly that stage's new tests;
  - seven deliberately buggy variants each fail exactly the tests for their mistake;
  - the full reference passes with 25 seeds.

## 7. Limits *(new; decision 6)*

**Decision (#174)**, for the project image only (challenges keep theirs):

| Limit | Value | Today's challenges |
|---|---|---|
| Wall clock per run | 20 s | 5 s |
| CPU (soft/hard ulimit) | 16 s / 17 s | time limit + 1 / + 2 |
| Memory (and swap) | 256 MiB | 128 MiB |
| Pids (threads count) | 64 | 64 |
| `/tmp` tmpfs | 32 MiB | 16 MiB |
| Output kept | 16 KiB | 16 KiB |
| Workspace | at most 12 editable files, 64 KiB each, 200 KiB in all | one 64 KiB source |
| Request | 256 KiB | 256 KiB |

Per-learner rate limit: 6 expedition runs a minute, as for submissions, and
**one run in flight per learner**: a new run is refused with `429` until the last one
finishes, so one learner holds at most one sandbox (amended on #174).

Wall clock and memory are **ceilings**: 6.3 (#176) and 6.6 (#179) measure the
reference solution under runsc and lower them if the measurements allow (amended on
#174).

## 8. Deterministic verification *(new; #179)*

The release gate needs verification that doesn't flake.

- Concurrency tests drive interleavings from a fixed seed: threads are started behind
  barriers and the expedition's read-only `faults` module decides, by seed, where a
  pause or failure happens. No test depends on wall-clock sleeps.
- Fault injection is explicit: the learner's code calls named hooks
  (`faults.point("after_debit")`) supplied by the expedition, and tests arm them.
- Every test runs 20 times in CI against the reference solution with different
  seeds and must pass every time, and against the starter it must fail the same way
  every time.
- *Implemented in #179:*
  - **The seed.** It travels in the run payload. A learner's verification always uses the definition's fixed seed, so verifying again replays the same scenarios; only the CI gate varies it (25 seeds). Requests can't set it.
  - **The rush is deterministic.** Read-only `app/db.py` reports every SQL statement to `app/faults.py`. The support module can then hold each filer at its first write until every filer has read, which reproduces the Last Item lab's check-then-write race on every run. A store that takes its write lock first is unaffected; the hold just times out.
  - **Wire faults.** A seeded httpx2 transport over the app's ASGI interface injects them against a fake clock: dropped connections, 503s, timeouts after the app ran, and slow replies. Nothing sleeps.

## 9. Progress and drafts *(ADR 0004; #180)*

- **Drafts** stay in the browser: one entry per expedition, keyed by its content
  version, holding the learner's editable files (at most 200 KiB by §7) and the
  current stage.
- **Results** are attempts in the Marshal's Log: a new record kind,
  `expedition-run` (stage, per-test outcomes, time), with concepts from each test's
  concept IDs, so mastery and mistakes work unchanged. Never the learner's source.
  The learner log's validation (#169) gains the new kind in the same change.
- **Versioning**: the definition has a version and fingerprint, like the bounty
  catalog; drafts and results name the version they were made against.

*As built (#180):*
- **Where results live.** Each graded run is kept in progress under `expeditions.<slug>.runs`: the stage, the content fingerprint, the verdict, the time, and the outcome of each test it ran, including every earlier stage's tests. The last 30 runs are kept, and the latest 10 of those keep their per-test detail. Saves from before this load unchanged. A run that failed because of the platform (`internal_error`) isn't recorded.
- **Feeding the log.** A passed or failed test is practical evidence for its concepts, and a skipped test counts for nothing, as with challenges. A hidden test stays unnamed in the log.
- **The light module.** Test names, stages, visibility and concepts live in `src/content/expeditions/concepts.ts`, so the trail page and the Marshal's Log never load the expedition chunk. A test checks it against the runner's manifest.
- **Sync.** `expedition-run` is a sync record. The log's model and migration 0002 add the kind, and the shared contract fixtures cover it. The record refuses a `files` field, so code can't travel.
- **Where it shows.**
  - The trail page shows "N of 4 stages passed".
  - A stage passed on another device counts as passed in the workspace for the same content version.
- **Drafts** are included in the log's export, since they're the learner's own work. Delete removes them. They are never synced.
- **No expedition bounties.** The Bounty Board stays on short daily work (ADR 0003): an expedition stage is too long for a daily bounty, and an expedition can't be claimed late in a week.

## 10. Budgets *(new)*

| Budget | Limit | Measured in |
|---|---|---|
| Project image size | under 250 MB uncompressed | #176 |
| Cold start of the project image under runsc | under 3 s to the first test | #176 |
| Full verification of stage 4, reference solution | under 12 s (leaves room in the 20 s limit) | #179 |
| Flakiness | 0 failures in 20 seeded runs of every test | #179 |
| Draft in local storage | under 220 KB per expedition | #177 |
| Main bundle | workspace route lazy-loaded; under +15 KB gzipped to the main bundle | #181 |

## 11. Scope *(roadmap MVP boundaries; decision 7)*

**Decision (#174).** One expedition. No multiplayer, no AI tutor, no grading by a
model, no real database server and no network access from learner code.

To make up for the missing tutor (amended on #174; tasks on #178):
- **Layered hints:** three per stage, from a nudge to nearly the answer, revealed one
  at a time.
- **Plain failure messages:** every test explains its failure in words, naming what
  it saw (for example, "Two filings for plot 7 both succeeded").
- **A reference walkthrough** for each stage, shown once that stage has passed.
- A second expedition is a follow-up on #182, not part of this phase.

## Consequences

- The runner gains a second request type and a second image; ADR 0001's isolation
  suite runs against both, under runc and runsc.
- The broker's single image becomes an allowlist of two.
- Expedition results join the Marshal's Log as a new record kind, so the learner
  log's server-side validation changes with #180.
- 7.5 renames its routes before they ship (if decision 1 holds).
