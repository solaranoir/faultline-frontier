# 0003: The Bounty Board (daily challenges)

- Status: accepted, 2026-12-05 (decisions confirmed on #142: points with limits; prerequisites decide assignment only). Amended 2026-12-05 by #136: warm-up requirements (§2) and the first-code guarantee (§4a). Amended 2026-12-06: warm-ups are optional for lesson completion (§2). Amended 2026-12-06 by #138: the record shape drops derivable fields and stores the selection reason (§5, §7), and the ledger keeps 180 rows (§8).
- Issues: #132 (Phase 4 tracker), #133 (this gate); implemented by #134–#140

## Context
Roadmap Phase 4 asks for "daily challenges, prerequisites, difficulty progression, completion rewards and assignment history". The deliverable is "a daily challenge experience with repeatable scheduling", and the release gate is "daily selection, completion, and history consistent".

Today the app has 34 modules on one path. All of them have a lesson, a guided simulation and a quiz; 15 have a graded challenge and 5 have a lab. Progress is stored in local storage (`faultline-frontier:progress:v1`) with timestamped quiz and challenge attempts. Lab outcomes are not saved.

There is no beginner tier: lessons are intermediate (20) or advanced (14), and challenges are intermediate (9) or advanced (6). Lesson prerequisites are free text.

Three other documents constrain the design:

| Source | Constraint |
|---|---|
| Roadmap, MVP boundaries | "Defer … elaborate reward economies". Persistence is PostgreSQL, with "local storage only for early prototype progress". |
| 7.5 Territories (`docs/design/phase5/docs/ARCHITECTURE.md`) | Prerequisites are *recommended* edges in a curriculum graph. Recommendations are deterministic, with no random scoring, and unknown progress is never treated as unfinished. |
| 7.6 Field Passport (`docs/design/phase6/docs/DESIGN-FREEZE.md`, Scope) | "No new backend, cloud sync, XP, streaks, gates". Records are local-first, exportable and deletable. |

## Decision
Each decision is labelled with its source: **R** (roadmap), **7.5**, **7.6**, or **new**.

### 1. A bounty points at existing verifiable work (new)
A bounty is a catalog entry (`src/content/bounties.ts`, #134) that points at one activity whose completion the app can already prove:

| Kind | Evidence that completes it |
|---|---|
| `challenge` | A challenge attempt with `passed: true` (the runner's "accepted") |
| `quiz` | A quiz attempt with `passed: true` |
| `lab` | A saved lab run with status `completed` and **every** goal `met` (#135) |

Bounties never introduce ungraded or self-reported work. The catalog has a `catalogVersion`. Any change the scheduler would see (adding or retiring a bounty, or changing a `kind`, `ref`, `rank` or `requires`) requires a version bump. A test enforces this with one pinned fingerprint per version. Titles and briefs are derived from the content each bounty points at, so lesson prose is never duplicated, and only the reward title is authored.

### 2. Difficulty progression uses three ranks (R, new)
The ranks are **Greenhorn**, **Deputy** and **Marshal**.
- **Rank is authored per bounty**, not derived from lesson difficulty, because quizzes on advanced lessons can be good Greenhorn work.
- **Rank policy (#134, #136):** a starting assignment that individual bounties can override.
  - Quizzes on intermediate lessons are Greenhorn, because recall is the lightest way in. Quizzes on advanced lessons are Deputy.
  - Intermediate coding challenges are Deputy, because they need working code under hidden tests.
  - Advanced challenges and the labs are Marshal, because they need design judgement across several failure modes.
  - The three beginner warm-ups are Greenhorn, so the first days include code.
  - #136's difficulty audit recorded re-rating candidates in its PR without applying them.
- **Starting rank and rank-up:** a learner starts as a Greenhorn. Three claimed bounties *at the current rank* promote them to the next rank, and late claims count.
- **No demotion:** rank never decreases.
- **Filling the Greenhorn tier:** the tier starts with quizzes, and #136 adds three short coding warm-ups so the first days include code. The warm-ups are self-contained, so like the Greenhorn quizzes they require no lesson, not even their own. Every other challenge and lab still requires its lesson.
- **Warm-ups don't change lesson progress (decided 2026-12-06):** each warm-up is offered on the page of the module it is attached to, marked optional, but it is not counted toward that module's completion (`optional: true` on the challenge). Attaching them therefore lowered nobody's progress; a learner who had cleared those modules stays at 100%. They remain Greenhorn bounties.

### 3. Prerequisites decide what can be assigned, never what can be opened (R, 7.5, 7.6)
A bounty's `requires` lists lesson slugs, and a bounty is assignable only when each of those lessons has `lessonCompletedAt`.
- **No locking:** lessons, labs, quizzes and challenges are never locked. 7.6 rules out gates, and 7.5 treats prerequisites as recommendations.
- **One rule at every rank (decided 2026-12-06, #134):** only Greenhorn has bounties with no requirements; every Deputy and Marshal bounty builds on lessons. A learner can therefore rank up through quizzes before finishing the lessons that open work at their new rank. The scheduler then falls back to earlier ranks (§4), and the board says so and names the lesson to finish (`src/bounties/unlock.ts`): among the rank's bounties needing the fewest unfinished lessons, the lesson they share most often, earliest on the trail. We chose this over opening some Deputy work without requirements, which would make an exception to the rule, would not help at Marshal, and would change picks.
- **Free text stays:** the lessons' free-text `prerequisites` remain display text.
- **Merging with 7.5:** when the 7.5 graph lands, `requires` can be generated from its recommended-prerequisite edges. The catalog tests already reject dangling IDs, self-loops and cycles, as the graph does.

### 4. One bounty per learner per local day, chosen deterministically (R)
- **The day** is the learner's local calendar date (`YYYY-MM-DD`) in the time zone reported by `Intl.DateTimeFormat().resolvedOptions().timeZone` at the moment of assignment. Both the date and the time zone are stored.
- **The learner seed** is a uint32, generated once with `crypto.getRandomValues` and stored in the ledger.
- **Selection** is a pure function (#137):
  - Inputs: learner seed, local date, catalog and `catalogVersion`, ledger history, and evidence.
  - It has no access to the clock, storage or `Math.random`.
  - It returns a bounty, or none, plus a machine-readable reason that the board shows as "Why this bounty?".
- **Candidate tiers** are tried in order, and the first non-empty one wins. A bounty is *fresh* when it has never been claimed and its activity has no evidence yet. Otherwise it is *familiar*.
  1. Fresh bounties at the current rank
  2. Familiar bounties at the current rank
  3. Fresh bounties at lower ranks
  4. Familiar bounties at lower ranks
  5. None: "Every bounty open to you has been claimed recently"

  Within every tier, a bounty must be active, have its `requires` met, and not have been assigned in the previous **14 days**.
- **The pick:** sort the chosen tier by bounty ID and take the index `floor(randomStream(learnerSeed, "bounty|" + localDate + "|" + catalogVersion)() × n)`. This reuses the engine's `fnv1a-mulberry32/1` streams (`src/engine/random.ts`), and the ledger records that algorithm name.
- **First-code guarantee (amendment, #136).** A learner's first three bounties include at least one coding challenge. When a learner already has exactly two assignments on earlier dates and neither was a challenge (claimed or not), the tiers above are tried with only their challenges, and the pick uses the same draw. Its reason code is `first-code`, which the board explains as "Your first coding bounty". If no challenge is eligible, the usual tiers apply. The rule counts assignments, not calendar days, so gaps between visits don't skip it. It is still pure, and it changes picks only for that third assignment.
  - **Why a rule and not just more warm-ups:** with about eleven Greenhorn bounties open to a newcomer and three of them code, a uniform draw misses code in the first three days for roughly a third of learners.
- **Assignment is persisted before it is shown.** Once a date has an assignment, nothing changes it: not a reload, a catalog update, a time-zone change or another tab. "Repeatable" therefore means two things. The same inputs always compute the same pick (golden fixture, #137). And an assigned day never changes (ledger, #138).

### 5. Completion and status (R)
Assignment status only moves forward:

```text
assigned ──(evidence on the assigned date)──────────────▶ claimed
    │
    └──(date passes with no evidence)──▶ expired ──(evidence within 7 days)──▶ claimed-late
```

- **Which evidence counts:** only evidence with `completedAt ≥ assignedAt` counts. Work done before the assignment doesn't claim it, which is why tier 1 prefers fresh bounties.
- **"On the assigned date"** is judged in the assignment's stored time zone.
- **When reconciliation runs:** on board load, on the progress-change event, and on the `storage` event. It is idempotent: a claim stores an `evidenceRef` holding the claiming attempt's `completedAt` (its activity is the row's snapshot kind and ref), and claimed rows are never revisited, so re-running it never claims twice. The claim time is that `completedAt`; there is no separate `claimedAt`.
- **Late claims** earn the same reward and count toward rank. After 7 days an expired assignment is final.
- **Unvisited days have no history.** A day on which the learner never opened the board was never assigned, so nothing is recorded for it. We don't fabricate expired rows for days the learner never saw. This changes the earlier wording of #138 and #140.

### 6. Rewards are recognition, not an economy (R, 7.6)
Claiming a bounty records:
- the reward title from the catalog (for example "Lease Breaker");
- the bounty's point value, which is fixed by rank (Greenhorn 10, Deputy 25, Marshal 50);
- progress toward the next rank.

Points have these limits:
- **Fixed value:** the value is set by rank. Points are never spent, traded, multiplied, decayed or compared with other learners.
- **Placement:** the total appears only in the history view, never as a headline number or in navigation.
- **Rank doesn't depend on points.** It comes from claim counts at each rank (§2), so points never unlock or gate anything.
- **No streaks, leaderboards, shop, bonuses or countdown pressure.** Expired days are shown factually, with no penalty or guilt copy, and never as "points lost".

**Why this satisfies 7.6's "no XP":** the freeze rules out XP as a progression currency. These points are a fixed record of claimed work, and nothing reads them except the history display. Removing them later is a display change; the claim records stay valid. (Decided on #142, 2026-12-05.)

### 7. Storage: local first, exportable, shaped for Phase 5 (R, 7.6)
- **Key and schema:** the key is `faultline-frontier:bounty-ledger:v1`, validated with Zod, and kept separate from the progress key so that progress saves are never at risk.
- **Record shape:**

  ```ts
  { version: 1, learnerSeed, algorithm: "fnv1a-mulberry32/1",
    assignments: [{ localDate, timeZone, catalogVersion, assignedAt,
                    snapshot: { title, kind, ref, rank, reward },
                    reason?: { code, rank, tierSize },
                    status, evidenceRef?: { completedAt } }],
    archived: { [rank]: { claimed, claimedLate, expired, points } } }
  ```

  - `localDate` is unique per ledger.
  - `snapshot` keeps a history row readable after a bounty is retired.
  - The bounty ID is not stored: it is `bounty.<kind>.<ref>` from the snapshot, which the catalog rules keep stable (§1).
  - Only `status` and `evidenceRef` ever change on a row, and only forward.
  - `reason` is the scheduler's "Why this bounty?" at assignment time, kept because its inputs (rank, evidence, catalog) change later. The lessons that made the bounty assignable are its catalog `requires`, so they are not stored.
  - `archived` holds the compacted totals described under Budgets.
- **Writes:**
  - Every write re-reads storage first, and if the date already has an assignment it adopts that one. Two tabs therefore converge on the same assignment.
  - Other tabs refresh on the `storage` event.
- **Clock moved backwards:** if today is earlier than the latest assigned date, the board shows the latest assignment with a notice and creates nothing.
- **Corrupt or unknown data** is copied to `…:backup` and the ledger starts fresh; the learner is told.
- **Reset** (with confirmation) clears the ledger and generates a new seed.
- **Export** downloads the JSON. Phase 5 (Marshal's Log) imports this shape when persistence moves to PostgreSQL.

### 8. Budgets (new)
- **Ledger size:** the ledger keeps the most recent **180** assignments, about six months of daily visits. Older ones are compacted into the per-rank totals in `archived`, so rank and points stay correct, and Phase 5 moves full history to the server. Measured in #138: about 75 KB typical (rows average about 410 bytes) and about 95 KB in the worst case (longest slug and title, longest time-zone name, every row claimed late). A test holds both under 120 KB. (366 rows in the original shape measured about 190 KB, which is why the shape and row count changed.)
- **Selection time:** under **5 ms** for the full catalog with 1,000 history entries (measured in #140).
- **Saved lab runs:** the 20 most recent per lab (#135).

## Alternatives considered
- **A global daily bounty (the same for every learner), from the date alone.** It's simpler and shareable, but it ignores prerequisites and rank. Per-learner seeds keep selection deterministic and still personal.
- **Deriving rank from lesson difficulty.** It leaves Greenhorn empty, because no content is rated beginner, and it ties bounties to lesson metadata that 7.5 may revise.
- **Locking content behind prerequisites.** 7.6 rules it out, and it would change lesson completion semantics that Phases 1–3 rely on.
- **Streaks.** 7.6 rules them out, and they punish learners for missing a day.
- **Storing the ledger in the progress record (version 2).** That couples a new, experimental feature to the progress migrations that every page depends on.
- **Backfilling expired rows for unvisited days.** That would invent assignments the learner never saw.

## Consequences
- **New code:**
  - `src/bounties/`: the scheduler, rank logic, ledger and reconciliation;
  - `src/schemas/bounty.ts` and `src/content/bounties.ts`;
  - `src/progress/evidence.ts`;
  - the `/bounties` route.
- **Testability:** the clock and time zone are injected everywhere, so unit tests and Playwright (`page.clock`) can step through days.
- **Unchanged:** lesson completion, the activity strip, and lab status (still kept separate from lesson completion, per 7.4).
- **Deferred:**
  - choosing an easier rank;
  - rerolling a bounty;
  - multiple bounties per day;
  - notifications;
  - cross-device sync (Phase 5);
  - the 7.2 home-page slot for today's bounty (#139 adds a plain teaser link for now).
