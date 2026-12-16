# 7.6 rules evaluator and award records (#118)

This covers P6-05-01 to P6-05-12, following the kit's [REQUIREMENT-EVALUATOR](phase6/docs/REQUIREMENT-EVALUATOR.md) and DESIGN-FREEZE decisions 8, 14, 17 and 19–23, as decided in #365 and #372. The code is in `src/passport/rules/`. It has no UI yet: the passport pages are #91.

Nothing can be awarded yet. Every definition is still a draft, and publication waits on the owner's sign-off (#372, item 7).

## The pieces

| Task | File | What it does |
|---|---|---|
| P6-05-01 | `schema.ts` | Strict zod schemas for competency and qualification definitions. Unknown keys, unknown concepts and unsupported predicates are rejected |
| P6-05-02 | `schema.ts`, `validate.ts` | Size (256 KB), depth (12) and node (500) limits, checked with an explicit stack **before** the recursive parse |
| P6-05-03 | `evaluate.ts` | The six evidence matches the definitions use |
| P6-05-04 | `evaluate.ts` | `all`, `any` and `at-least`, with explicit exclusions |
| P6-05-05 | `validate.ts`, `evaluate.ts` | Competency references, evaluated in dependency order; cycles and dangling references are rejected |
| P6-05-06 | `evaluate.ts` | Cumulative levels |
| P6-05-07 | `evaluate.ts` | Controlled comparisons, counted only while both runs are still trusted |
| P6-05-08 | `evaluate.ts` | An explanation tree: status, reason code, counted and required, missing items, cited evidence |
| P6-05-09 | `lifecycle.ts`, `definitions/published.ts` | draft → review → published → retired, and the version digest |
| P6-05-10 | `awards.ts` | Award snapshots |
| P6-05-11 | `awards.ts` | Idempotent issuance, safe across tabs |
| P6-05-12 | `awards.ts`, `persistence/ledger.ts` | Affected awards |

## Validation before evaluation

`validateRegistry` reports every problem it finds, and `evaluatePassport` evaluates nothing while there are any. It checks:
- depth, node count, and rule ids unique within a definition version;
- no empty groups;
- possible thresholds: `at-least` between 1 and its number of children, and `atLeast` no more than the distinct items or activities listed;
- well-formed items for each match;
- version pins only on lab matches;
- every unavailable rule says why;
- competency references resolve, and the competency graph is acyclic across every version;
- no definition version is defined twice;
- **reuse is authored:** two children of a group may count the same item for the same match only if the group says `reuseEvidence`.

The shipped definitions pass, and `validate.test.ts` checks that.

## Outcomes

Each rule gets one of four outcomes: `satisfied`, `unsatisfied`, `insufficient-evidence` or `not-applicable`. Nothing is numeric mastery.

**Groups.**
- A child marked `applicable: false` leaves an `all` or `any` group's denominator. An `at-least` group keeps its fixed count.
- A group with no applicable children is `not-applicable`, and never awards.
- Enough satisfied → `satisfied`. Satisfied plus unknown could still reach the threshold → `insufficient-evidence`. Otherwise `unsatisfied`.

**Evidence leaves.** A leaf counts distinct items, or distinct activities, never the same one twice. Each counted unit cites one record: the smallest id that shows it, so the result doesn't depend on order.

| Match | Shown by | A known failure |
|---|---|---|
| `lesson-completed` | a lesson completion | none: absence is unknown |
| `item-correct` | a quiz answer, challenge test or expedition test that passed, or a lab goal met in a completed run | answered or run, and never passed |
| `lab-run-all-goals` | a completed run that met every goal | completed runs, none meeting every goal |
| `challenge-accepted` | a runner-graded attempt the runner accepted | attempts, none accepted |
| `lab-assertions-held` | a completed run where the assertion passed | the assertion failed, never passed |
| `controlled-comparison` | a derived comparison whose two runs are still trusted evidence | none |

An item counts as shown if **any** trusted attempt shows it; a later failed attempt doesn't take it away (#377, item 1).

An activity counts as failed only when every item in it failed.

**Never counts:**
- imported evidence, self-reports and reflections;
- a source the content no longer has (`unavailable`), or `invalidated` evidence;
- records quarantined as conflicting (the index leaves them out);
- optional warm-ups (#158);
- runs that ran out of budget or errored (cancelled runs are never saved);
- inconclusive or unevaluated assertions;
- a record of a different version, when the rule pins one;
- a source whose kind doesn't match the expected verification.

All of these leave the item **unknown**, so the rule is at most `insufficient-evidence`.

**Truncation.** If the index dropped older records past its 10,000 budget, an older pass might be missing, so known failures count as unknown.

**Unknown is not empty.** If progress couldn't be read, `evaluatePassport` returns `unknown` and evaluates nothing.

## Competencies and levels

- **Cumulative levels:** a competency holds the highest level that is satisfied along with every level below it (DESIGN-FREEZE 17). Every level is still evaluated, so the explanation shows what the next level needs.
- **A competency reference** ("C-BR-01 at Applied") is satisfied when every level up to the one required is satisfied. If a lower level is unsatisfied, so is the reference. If a lower level is unknown or can't apply, the reference is `insufficient-evidence`.
- **Order:** competencies are evaluated in dependency order. The v1 definitions declare no dependencies (#365, item 5), but the evaluator supports them.

## Lifecycle and digests

- **The lifecycle:** draft → review → published → retired. A review can go back to draft. No other move is allowed.
- **Current version:** for each id it's the published version if there is one, otherwise the newest version not retired. Only the current version is evaluated, and only a published one awards. Retired versions stay inspectable and keep their awards.
- **Digest** (#365, item 6): SHA-256 over canonical JSON (sorted keys, no whitespace, UTF-8). It leaves out the lifecycle fields (`status`, `reviewedAt`, `reviewedBy`, `publishedAt`) and `draftReasons`.
- **Immutability:** publishing a version adds its digest to `PUBLISHED_DIGESTS`. `lifecycle.test.ts` fails if a published or retired definition no longer matches. Entries are never removed.
- **No publishing yet:** another test fails while anything is published, until the owner signs off. Remove that test as part of the first publication.

## Awards

**What can be awarded:**
- **A competency endorsement**, once per level held (`C-BR-01@1/applied`).
- **A qualification** (`Q-BR-001@1`).

Both need a published current definition and a satisfied root. Anything else a definition relies on must be published too. A qualification that requires "C-BR-01 at Applied" is awarded only if C-BR-01 is published, so the requirement can't change underneath it (#377, item 3).

**What each award records** (`AwardSchema`):
- its kind, definition id, version and level;
- the digest of its definition;
- the time it was recorded;
- the evidence it cites;
- a **snapshot**: each rule's outcome by rule id, and the other awards it **relied on**, such as the competency levels a qualification required.

The qualification doesn't copy the competency evidence. It points at the competency awards instead, which keeps the ledger small. A worst case, with every shipped definition earned at every level and every item cited, is about **114 KB of the 256 KB** ledger budget.

**Issuing:** `eligibleAwards` lists what the evaluation earns now. `issueAwards` records it through the ledger repository:
- **Idempotent:** an award already recorded for that definition version and level is left alone.
- **Across tabs:** a commit names the revision it read. If another tab committed first, the commit is refused as stale; this tab reads again and retries, and finds those awards already recorded.
- **Can't write:** a read-only ledger (newer or unreadable) or a full one is reported, and nothing changes.

**Current eligibility is separate from awards** (DESIGN-FREEZE 14):
- An award is never withdrawn when evidence later goes missing: progress keeps only the newest runs and attempts.
- It isn't withdrawn when a new version is published either; v1 awards stay when v2 is published.
- There is no expiry.

**Affected awards** (DESIGN-FREEZE 23):
- Deleting evidence through the ledger marks every award that cited it as affected, and redacts the reference.
- It also marks the awards that relied on those, such as a qualification on a competency level.
- `awardStanding` also reports an award as affected while evidence it cites is quarantined as conflicting.
- Evidence that is merely gone, pruned by retention, leaves an award recorded (#377, item 4).

## Decided

Decision **#377** settled five interpretations the contract leaves open, and the owner approved all five recommendations on 2026-12-15:
1. one passed attempt counts;
2. different criteria may cite one lab run;
3. competency levels are awarded too, and qualifications rely on published competencies;
4. only deletion or conflict marks an award affected;
5. no version pins until publication.

Item 5 comes back at publication.

## Left for later tickets

- **#91 (passport interfaces):**
  - word the reason codes and missing items;
  - show current eligibility next to award history;
  - label affected awards;
  - call `issueAwards` when evaluation finds something new.
- **#119 (archive, import/export and print):** imported awards (`origin: "imported"`).
- **Publication:** the owner's sign-off, then the digests in `PUBLISHED_DIGESTS`. When publishing, consider pinning each lab match to the lab's model version.
