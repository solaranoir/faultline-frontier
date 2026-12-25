# ADR 0004: Marshal's Log

- **Status:** Accepted (2026-12-06, PR #185)
- **Date:** 2026-12-06
- **Context:** Roadmap Phase 5, the Marshal's Log (tracker #173). Story 5.1, the architecture gate (#164).
- **Decisions confirmed on #164:** 2026-12-06.

The roadmap: "Persist attempts, outcomes, concept mastery, mistakes and recommended
practice." **Deliverable:** a personal learning dashboard that survives sessions.
**Release gate:** attempts and mastery survive sessions. Its architecture section
names **PostgreSQL** for persistence. The 7.6 Field Passport freeze says "no new
backend, cloud sync". This ADR settles the conflict and the contracts the stories
build on.

Each decision is labelled with where it comes from: **roadmap**, **7.5** or **7.6**
(the redesign kits), **ADR 0003**, or **new**.

## 1. What's recorded today (audit)

| Record | Where | Holds | Supports | Doesn't support |
|---|---|---|---|---|
| Progress v1 | `faultline-frontier:progress:v1` (`src/progress/progress-schema.ts`) | Per lesson: completion and simulation timestamps; quiz attempts (score, passed, time); challenge attempts (score, passed, verdict, time) | Attempts and outcomes per activity | **Mistakes**: no record of which question was missed or which test failed. **Mastery**: nothing maps to concepts. |
| Lab runs | Inside progress v1 (`labRuns`, 20 most recent per lab) | Model and version, seed, settings, status, **per-goal outcome**, trace hash; since 7.6, each lab assertion's outcome and a workload fingerprint (the faults run) on the 10 most recent runs (#372) | Lab outcomes and per-goal mistakes | Concepts (goals aren't mapped yet) |
| Bounty ledger v1 | `faultline-frontier:bounty-ledger:v1` (ADR 0003 §7) | Daily assignments, statuses, archived totals | Bounty history | n/a: not an assessment record |
| Runner job store | In memory in the runner API, 10,000 most recent, lost on restart | Submissions and per-test results | Nothing durable | Must not become learner storage: the runner stays stateless (§2) |

So two gaps need new data before anything else: **per-item attempt detail** (§4,
#165) and a **concept map** (§5, #166).

## 2. Where progress lives: local first, with optional sync *(roadmap + 7.6, new)*

**Decision (#164, option c).** The browser stays the store the app reads and writes.
A learner can turn on sync, which copies records to PostgreSQL in the background and
merges them back on other devices.

- The app works fully offline and without an account. Sync failures never block
  learning, and nothing is ever lost because the server was unreachable.
- PostgreSQL arrives as the roadmap asks, but as a sync target, not a dependency.
  This satisfies 7.6's intent (local-first, learner-controlled data) while giving
  learners a way to keep progress across devices.
- **A separate service** (working name `services/log`, FastAPI) owns the database.
  The runner API and the sandbox never get database access or credentials (the
  roadmap's security gate; ADR 0001). It joins `compose.yaml` (#141) behind its own
  network.
- Rejected: **server first** (needs the server to save anything, conflicts with 7.6);
  **local only** (progress can never leave one browser, and the roadmap's
  PostgreSQL waits indefinitely). Local-only is still where 5.2–5.5 and 5.8 start:
  sync (#169, #170) layers on top without changing them.

### Local storage
Progress keeps its key (`faultline-frontier:progress:v1`) and version. The attempt
detail in §4 is purely additive and optional, and the schema drops fields it doesn't
know, so no migration or key change is needed (amended in #165: a key change would
only add risk, since a failed parse resets progress). IndexedDB is the 7.6 plan for its larger
evidence ledger; Phase 5 stays on local storage while it fits the budget (§8), and
the migration to IndexedDB, if needed, is 7.6's.

## 3. Identity: an anonymous learner key *(new)*

**Decision (#164).** No accounts, email or personal data.

- Turning on sync creates a **learner ID** (random UUID) and a **learner secret**
  (128 random bits from `crypto.getRandomValues`). Both stay on the device.
- The secret is shown once as a **recovery code**: 26 base32 characters in groups of
  five (for example `K7Q2M-…`). The learner saves it; entering it on another device
  restores their history. The UI says plainly that a lost code can't be recovered.
- *Amended in #170:* the secret is 26 random base32 characters (130 bits), grouped
  5-5-5-5-6, and the learner confirms by typing the last group back. The **learner ID
  is derived from the secret** (SHA-256 with a fixed prefix, shaped as a version-8
  UUID) rather than drawn separately, so the code alone restores history. Knowing the
  ID reveals nothing about the secret. Typed codes ignore case, spaces and dashes, and
  read 0, 1 and 8 as O, I and B.
- The server stores the learner ID and **SHA-256 of the secret** only. (The secret is
  high-entropy random data, not a password, so a slow hash adds nothing.) Requests
  authenticate with the secret as a bearer token over TLS.
- "Sign out of this device" forgets the key, and the learner chooses whether to keep
  or clear local data. "Delete my synced data" removes every server row for the
  learner ID (§9).
- Accounts are deferred. A later account system can adopt existing learner IDs.

## 4. Attempt detail *(new; #165)*

New optional fields, so saves from before load unchanged.

```ts
QuizAttempt += {
  id?: string;   // client-generated UUID v4; the sync key
  answers?: Record<questionId, { chosen: string[]; correct: boolean }>;
}
ChallengeAttempt += {
  id?: string;
  tests?: Record<testId, "passed" | "failed" | "error" | "skipped">;
  // The runner's own outcomes. A test missing from the record didn't run
  // (for example after a timeout). Never the learner's source code.
}
LabRun += { id?: string }   // goals already carry per-item outcomes
```

*Amended in #165:* quizzes and challenges have no content version today, so there
is no `quizVersion` or `challengeVersion` to record. Add them when content versioning
arrives (#175 introduces it for expeditions).

- **Older attempts without detail count as "outcome only".** They show in the
  timeline but never create mistakes or move mastery up or down.
- **Caps:** per-item detail is kept on the **10 most recent attempts per activity**
  (decided in #165, down from 20, to fit the budget in §8);
  older attempts keep their outcome only. Trimming never fails a parse (the same rule
  as `labRuns`).
- Each attempt gets a stable `id` when recorded, so sync can merge by union (§7).

## 5. Concepts: the 7.6 competency set, as a draft *(7.6; #166)*

**Decision (#164).** Phase 5 adopts the 24 competency IDs in
`docs/design/phase6/docs/competency-inventory.csv` as its concept set, **as a draft**:
IDs are stable from now on, while titles and groupings can still change through review.

| Territory | Concepts |
|---|---|
| Breaker Ridge | `C-BR-01` circuit breaker behaviour, `C-BR-02` graceful degradation, `C-BR-03` recovery verification |
| Phantom Flats | `C-PF-01` idempotency, `C-PF-02` transaction safety, `C-PF-03` consistency guarantees |
| Deadlock Canyon | `C-DC-01` structured concurrency, `C-DC-02` cancellation, `C-DC-03` contention and race analysis |
| Signal Basin | `C-SB-01` retry and backoff, `C-SB-02` timeout management, `C-SB-03` delivery semantics |
| The Last Outpost | `C-LO-01` metrics interpretation, `C-LO-02` trace and log correlation, `C-LO-03` incident diagnosis |
| The Forge | `C-FG-01` asynchronous programming, `C-FG-02` runtime behaviour, `C-FG-03` automated testing |
| Cross-territory | `C-XT-01` fault modelling, `C-XT-02` invariant design, `C-XT-03` reproducible experimentation, `C-XT-04` mitigation evaluation, `C-XT-05` distributed failure diagnosis, `C-XT-06` reliability test design |

- Every quiz question, challenge test and lab goal maps to one or more concept IDs,
  stored beside the content it describes. Integrity tests require every concept to
  be assessed by at least two items, one of them practical (#166).
- 7.6 later layers its qualifications and awards on the same IDs. Phase 5 doesn't
  publish awards or claim verification: the draft status stays visible in code.

## 6. Mastery: states, not scores *(7.6 + new; #167)*

**Decision (#164).** Each concept has one of four states, derived deterministically
from evidence. No percentages, points or XP, and mastery never locks content (7.6).

| State | Proposed rule (5.4 confirms with property tests) |
|---|---|
| Not started | No detailed evidence for the concept |
| Practising | Some evidence, but not yet "demonstrated" |
| Demonstrated | A correct quiz item **and** a practical pass (a passed challenge test or a met lab goal) for the concept, both since its last unresolved mistake |
| Needs review | A mistake recorded after the concept was demonstrated, not yet resolved |

*Rules as built (#167, `src/mastery/`).* Evidence is item-level and comes only from
attempts with detail (§4). A challenge test counts when it passed, failed or errored
(skipped tests say nothing); a lab goal counts when met or not met, and only from runs
that completed. Each concept's evidence is read in time order: a miss clears
everything noted so far, so "demonstrated" always means a correct quiz answer and a
correct practical result **both after the latest miss**. Evidence stamped after `now`
is ignored. States order as not started < practising < needs review < demonstrated,
and property tests show adding a correct result, at any time, never lowers one.

- **Mistakes** are missed quiz questions, failed challenge tests and unmet lab goals.
  A later correct attempt on the same item resolves one; resolved mistakes stay in
  history. Outcome-only (v1) attempts never create mistakes.
- `deriveMastery(evidence, conceptMap, now)` is pure: no clock, storage or
  randomness inside, like the Bounty Board scheduler (ADR 0003). Every state carries
  the evidence behind it, so the dashboard can always say why.
- **Recommended practice** (#168) is also pure and deterministic, and points only at
  existing activities, with a reason for each.

## 7. Sync contract *(new; #169, #170)*

- **Push:** `POST /v1/learners/{id}/records` with a batch of records, each keyed by
  its client `id`. Writes are idempotent: a repeated record is a no-op.
- **Pull:** `GET /v1/learners/{id}/changes?since={cursor}` returns records the device
  hasn't seen and a new cursor.
- **Merge rules:**
  - attempts and lab runs are append-only: merge by union of IDs;
  - lesson and simulation completion: the earliest timestamp wins;
  - bounty ledger rows: one per `localDate`; the earliest-created row wins and status
    takes the furthest forward of the two (ADR 0003's forward-only statuses); the
    learner seed is the one from the first device to sync.
- The server validates every record with the same rules as the client schemas
  (JSON Schema generated from the Zod schemas, with a parity test).
- **First sync imports** an existing local learner (progress, with or without attempt detail, and bounty
  ledger v1), once and idempotently.
- *Client, as built in #170 (`src/sync/`):*
  - A round pulls first, folds records in with the same rules as the server, then
    pushes records whose fingerprint the server hasn't acknowledged. The cursor and
    acknowledgements are saved only after the data they cover, so a round cut off
    anywhere loses nothing and duplicates nothing.
  - Attempts saved before attempt IDs get an ID derived from their content, so
    repeated imports give the same ID.
  - Records this version can't store (an unknown kind, a field it doesn't
    recognise) are skipped and counted, never applied.
  - Bounty rows older than a device's own window are skipped once it has archived
    rows, because its archived totals may already count them. Archived totals stay
    per device.
  - Rounds are serialised across tabs with Web Locks where available. Tabs pick up
    each other's progress through storage events.
  - Turning sync off, or the dashboard's local delete, forgets the key on this device
    only. The server copy is deleted only by "Delete my synced data".

### Database (PostgreSQL)
*As built in #169* (the proposal had a table per record kind and Alembic):

- Two tables. `learners` (id, SHA-256 of the secret, created) and `records`
  (learner, kind, record key, JSONB body, `seq`). The primary key
  (learner, kind, record key) makes every write idempotent. The key is the client
  `id` for attempts and lab runs, `slug|lesson` or `slug|simulation` for completions,
  `localDate` for bounty rows, and `seed` for the learner seed. Deleting a learner
  cascades to their records.
- `seq` comes from one sequence and is bumped whenever a merge changes a row, so the
  pull cursor is simply the last `seq` seen. No `sync_cursors` table is needed: the
  device keeps its own cursor.
- One table with a JSONB body, rather than a table per kind, because the server never
  queries inside records; it stores, merges and returns them. Bodies keep the
  browser's own strings (timestamps included) so records round-trip exactly; merges
  compare parsed instants.
- Migrations are numbered SQL files in the package, applied forward only at start-up
  under a lock. That avoids Alembic for two tables; adopt it if the schema grows.
- Validation: Pydantic models that mirror the Zod schemas and forbid unknown fields,
  so nothing else (source code above all) can be stored. The parity test against the
  Zod schemas lands with the client in #170, where records are built.

API: `PUT /v1/learners/{id}` registers (idempotent for the same secret),
`POST …/records` pushes, `GET …/changes?since=` pulls (also the server-side
export), `DELETE /v1/learners/{id}` hard-deletes. Unknown learners and wrong secrets
get the same 401. Rate limit: 120 requests a minute per learner, in memory.
Network: the database sits on an internal network that only the log service joins.

## 8. Budgets *(new)*

| Budget | Limit | Measured in |
|---|---|---|
| Progress in local storage, worst case: 40 attempts at every quiz and challenge in a year | under 1,400 KB (raised from 400 KB in #165, from 450 KB in #302 when new quiz questions reached 450.1 KB, from 500 KB in #287 when six new lessons reached 586.6 KB, from 650 KB in #322 when four more lessons and a lab challenge reached 713.0 KB, from 750 KB in #338 when five more lessons and a lab challenge reached 796.7 KB, from 900 KB in #329 when six more lessons and a lab challenge reached 902.7 KB, from 950 KB in #330 when two more lessons and their challenges reached 967.1 KB, from 1,000 KB in #337 when four more lessons and five challenges reached 1,034.3 KB, from 1,100 KB in #334 when five more lessons and six challenges reached 1,113.4 KB, from 1,200 KB in #324 when five more lessons and six challenges reached 1,194.6 KB, and from 1,300 KB in #343 when four more lessons and five challenges reached 1,261.0 KB) | #165, #172, #302, #287, #322, #338, #329, #330, #337, #334, #324, #343 |
| Bounty ledger | unchanged: under 120 KB (ADR 0003 §8) | — |
| Mastery and mistakes derivation, heavy learner | under 5 ms median | #167 |
| Dashboard first render after load | under 100 ms on the CI desktop project | #172 |
| Sync push batch | under 256 KB; larger histories split into batches | #169 |
| Database growth | under 7,400 rows per heavy learner per year (about 2,000 in #169; raised to 3,500 in #287 when six new lessons reached 3,121, to 4,000 in #322 at 3,817, to 4,600 in #338 at 4,267, to 5,000 in #329 at 4,799, to 5,300 in #330 at 5,127, to 5,700 in #337 at 5,495, to 6,200 in #334 at 5,945, to 6,800 in #324 at 6,395, and to 7,400 in #343 at 6,763) | #169, #287, #322, #338, #329, #330, #337, #334, #324, #343 |
| Bundle | dashboard route lazy-loaded; under +25 KB gzipped to the main bundle | #172 |

## 9. Privacy *(7.6 + new)*

- **Never stored on the server:** learner source code, IP addresses beyond in-memory
  rate limiting, user agents, or anything identifying. Logs carry no learner content
  or secrets (tested).
- **Export:** the dashboard downloads everything local as one JSON file; with sync
  on, the server's copy can be downloaded too.
- **Delete:** local reset clears progress and the ledger on the device. "Delete my
  synced data" hard-deletes every row for the learner ID and forgets the key.
- Records aren't tamper-proof, and the UI never claims they are (7.6).

## 10. Naming *(new)*

**Decision (#164).** The per-lesson progress panel, titled "Marshal's Log" today
(`src/components/learning/LessonProgress.tsx`), is renamed **"Mission Manifest"**.
**"Marshal's Log"** is the new dashboard (#171).

## 11. Bounty history *(ADR 0003)*

**Decision (#164).** The bounty ledger keeps its own key and schema (ADR 0003 §7) but
joins the same persistence: it's included in the dashboard's export and reset, and it
syncs under the merge rule in §7. Its export shape stays the import format.

## Consequences

- 5.2–5.5 and 5.8 deliver a complete local dashboard on their own; 5.6 and 5.7 add
  sync without changing them.
- A new service, and the first database, enter the stack, with the operational load
  that brings: backups, migrations, a TLS endpoint. The runner and sandbox are
  untouched.
- 7.6 (#116, #117, #120) reuses the concept IDs, mastery evidence and recommendation
  reasons instead of building parallel ones.
- A lost recovery code means synced history can't be restored on a new device; local
  data on existing devices is unaffected.
