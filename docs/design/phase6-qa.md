# 7.6 Field Passport: QA and release report (#121)

This is Gate G for the Field Passport and the last QA gate of Phase 7. It covers everything 7.6 merged into `phase_7a/7a.0`, as at 457c52c:

| Issue | Merged in |
| --- | --- |
| Architecture gate #114 | #365 |
| Taxonomy #116 | #373 |
| Evidence and ledger #117 | #374, #376 |
| Evaluator #118 | #378 |
| Interfaces #91 | #382 |
| Archive, export and print #119 | #384 |
| Recommendations #120 | #387 |

It also covers the two PRs this gate stacks on: the art label zones (#390, for #115) and this one.

It maps every row of the kit's release acceptance (`docs/design/phase6/testing/ACCEPTANCE.md`) and every QA task, P6-09-01 to P6-09-14, to its evidence. Where there is no evidence, the row says so: **no row claims a pass it can't show**.

## Release status: signed off with one known gap (2026-12-16)

> **Screen reader support is not functional.** The owner ran the screen reader session on the finished site (#254): VoiceOver with Safari does not work properly. The automated accessibility checks below pass, but they don't replace a working screen reader experience. **The fix is shelved** by owner decision and resumes at a later stage under #395, which has no phase assigned yet.

Testing found three defects, fixed on #392 and #390:

- **Controls under 44 px.** Standalone links on six passport pages were 20 to 28 px tall: route and card links on the seals, print links and the back links on narrow screens, the overview's summary headings, "Back to export and print", and the not-found page's link. They now meet the kit's 44 px. A new check covers every control on every passport page.
- **Art label zones unused.** The cover and card art leave a clear zone for live text, which the site never set. Fixed in #390.
- **No check that awards never expire.** Not a defect, but nothing showed it. A test now does.

The owner's decisions:

| Item | Decision |
| --- | --- |
| Visual baselines for the passport pages, in both themes at four widths | **Approved** (#391, item 1); 72 baselines added in #393 |
| Print artwork at actual size | **Approved** (#391, item 2; #115 closed) |
| Screen reader session | **Run; not functional.** The fix is shelved to #395 (#254 closed) |
| Publishing any definition | Still waits on the owner's sign-off. Every definition is a draft, so nothing can be earned yet (decision #372, item 7) |

## Commands, versions and outcomes (P6-09-14)

Versions:

- Node 22.23.4
- Vite 8.3.8
- Vitest 5.1.0
- Playwright 1.65.2
- React 19.3.1
- TypeScript 6.0.3

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` | pass |
| Types | `npx tsc -b` | pass |
| Unit | `npx vitest run --maxWorkers=2` | 123 files, 2,651 tests passed |
| Build | `npm run build` | pass |
| Passport end to end | `npx playwright test e2e/passport.spec.ts e2e/passport-exports.spec.ts --workers=2` | 49 passed, 17 skipped by project |
| Passport accessibility | `npx playwright test e2e/accessibility.spec.ts -g passport --workers=2` (four projects: desktop, mobile, both themes) | 56 passed |
| Full end to end, 7.1–7.5 regression | CI, "Playwright smoke and accessibility", on this PR | See the PR's checks |
| Visual, 7.1–7.6 | CI, "Visual regression (both themes, four widths)" | Pass on #392; the passport pages' 72 baselines are added in #393 |

**Why the full suite runs in CI.** Locally, the full Playwright suite (about 2,000 tests) doesn't finish under this machine's memory pressure, so it runs in CI. CI also runs the runner and learner log API suites and the sandbox jobs. 7.6 changes none of their code.

**Port 4173 conflict.** Run local Playwright with `PLAYWRIGHT_PORT` set when another project's preview server holds 4173. With `reuseExistingServer`, Playwright would otherwise test that project's app.

## Evaluator

| Row | Task | Evidence |
| --- | --- | --- |
| all/any/at-least truth tables, including excluded children | P6-09-01 | `evaluate.test.ts` "group rules: truth tables" covers every all, any and at-least combination of satisfied, unsatisfied, insufficient and not-applicable children, with the expected status and count. |
| Empty groups rejected; no vacuous awards | P6-09-01 | `validate.test.ts` "structural checks" rejects an empty group, impossible or zero thresholds, and more items asked for than listed. `evaluate.test.ts` "never satisfies a group with no applicable children". |
| Bounded depth and size | | `validate.test.ts` "bounds": depth 12 is allowed and 13 rejected; more than 500 nodes is rejected; size, depth and nodes are checked before the recursive parse. |
| DAG cycles rejected | | `validate.test.ts` "reject competency cycles, including a competency that requires itself". `evaluate.test.ts` "refuse to evaluate a cyclic or invalid registry". |
| Stable ordering | P6-09-02 | `evaluate.test.ts` "gives the same result in any order", 8 seeded shuffles. `recommend.test.ts` "is the same on shuffled candidates and shuffled evidence", 25 seeds. |
| Duplicate attempts change nothing | P6-09-03 | `evaluate.test.ts` "gives the same result with duplicate records", 3 seeds; "never count the same item twice". `identity.test.ts` "keeps exact duplicates once". |
| Cumulative progression | P6-09-05 | `evaluate.test.ts` "competencies and cumulative levels": the highest consecutively satisfied level is held, the levels above are still evaluated, a reference means that level or above, and "cumulativeLevel stops at the first level not satisfied". |

## Evidence

| Row | Task | Evidence |
| --- | --- | --- |
| A native pass is accepted | | `evaluate.test.ts` "evidence predicates" and "the kit's smoke checks". |
| Cannot award: imported spoof, self-report, wrong version, cancelled run, inconclusive assertion, missing source, conflicting attempt | P6-09-04 | `evaluate.test.ts` "evidence that can never award": imported, self-reported, a reflection, the wrong version, a run that ran out of budget, a run that errored (a cancelled run is never saved), a source the content no longer has, invalidated, an optional warm-up, an inconclusive assertion, conflicting evidence, a missing source and an unreadable index. `identity.test.ts` "imports … are forcibly relabelled imported and unverified, whatever they claim". `portability.test.ts` "labels every imported record imported and unverified, and none of it counts". |
| Comparisons match workload and authored assertions | | `adapters.test.ts` "controlled comparisons": the same workload, different settings, the same seed and model version, a miss then a fix, and runs saved before 7.6 can't pair. `evaluate.test.ts` "comparison criteria": both runs must still be trusted evidence. |
| A missing source stays unknown | | `adapters.test.ts` "reports nothing for nothing done: missing data is unknown, not failed", and "leaves assertions out of a run saved before 7.6". `index.test.ts` "is unknown, not empty, when progress couldn't be read". |

## Awards

| Row | Task | Evidence |
| --- | --- | --- |
| One per definition version, across tabs | P6-09-10 | `awards.test.ts` "is idempotent", and "is idempotent across tabs: a tab that read before another committed retries, and records nothing twice". `ledger.test.ts` "can't be duplicated even by hand". `PassportContext.test.tsx` "doesn't record again when another page opens the passport". |
| v1 kept when v2 is published | P6-09-06 | `awards.test.ts` "keeps v1 awards when v2 is published". `lifecycle.test.ts`: the transitions, the published version is current, and published digests never change. |
| Deletion marks affected and redacts personal references | P6-09-07 | `ledger.test.ts` "deletion and suppression": a tombstone and an affected award, a reflection removed outright, a qualification affected through a competency level. `awards.test.ts` "affected awards". `passport-tools.test.tsx` "deletes a record after confirming, offering a backup first, and marks the awards that cited it". |
| No automatic expiry | | `awards.test.ts` "never expires: an award has no expiry, and the schema refuses one" (added here). |

## Storage

| Row | Task | Evidence |
| --- | --- | --- |
| Migration preserves data; an unknown version aborts | P6-09-08 | `repository.test.ts` "migration": a step-by-step upgrade keeps records; version 1 → 2 adds the imported lists; a newer version is left untouched and read-only; a missing or throwing step aborts without writing; an unreadable ledger is left until an explicit reset, which returns a backup. |
| A stale preview is rejected | P6-09-09 | `portability.test.ts` "rejects a stale preview". `passport-tools.test.tsx` "refuses a stale preview and shows a fresh one". |
| Quota errors roll back | P6-09-08 | `repository.test.ts` "rolls back a commit that hits the quota", and "refuses a ledger over its 1024 KB budget". `portability.test.ts` "writes nothing when the result wouldn't fit". |
| Volatile mode is labelled | | `repository.test.ts` "falls back to a labelled volatile mode", in both cases. `PassportLayout.tsx` shows the notice. |
| Reset is explicit | | `repository.test.ts` "reset". `passport-tools.test.tsx` "resets after confirming, with the explanation and a backup offered first". |

## Imports

| Row | Task | Evidence |
| --- | --- | --- |
| Rejects: over 10 MiB before parsing, depth over 12, over 10k records, malformed schema, unsupported versions | P6-09-09 | `portability.test.ts` "reading an import file", one test for each. `passport-tools.test.tsx` "rejects a file over 10 MiB without reading it". |
| Preview shows conflicts | | `portability.test.ts` "skips exact duplicates and quarantines conflicts", "treats a summary export … as duplicates". |
| Imported provenance is forced | | As in Evidence, above, plus the round trip below. |
| No executable content | | `passport-exports.spec.ts` imports and displays a hostile reflection (an `onerror` image and a script) and checks it shows as text and never runs. `portability.test.ts` "escapes user text" in the Markdown. |
| Rollback | P6-09-09 | `portability.test.ts` "commits all of a preview at once, then the same file changes nothing". A refused commit writes nothing (stale, over budget). |

## UI

| Row | Task | Evidence |
| --- | --- | --- |
| Six views and deep links | | `passport-pages.test.tsx` "routes and navigation": each view deep-links and marks its section current; unknown links recover; back works. `passport.spec.ts` "passport journey". |
| Keyboard and focus | P6-09-12 | `passport.spec.ts` "the sections work from the keyboard". `accessibility.spec.ts` checks every passport route with axe, which includes focus order and names. |
| Screen-reader status | P6-09-12 | Statuses are text with an `sr-only` prefix (`StatusLabel`). Results such as the archive's match count, saves and imports are announced through `role="status"` (`ArchivePage.tsx`, `ExportsPage.tsx`). **Manual pass: run, and screen reader support is not functional.** The fix is shelved to #395. |
| 44 px controls | | `passport.spec.ts` "every control on every passport page is at least 44 × 44 px" (added here). It checks 11 pages, desktop and mobile, and found the links fixed on this PR. |
| 320 px without horizontal scroll | P6-09-13 | `passport.spec.ts` "no page overflow" at 320, 768, 1024 and 1280 px. `passport-exports.spec.ts` and `accessibility.spec.ts` check every passport route at 320 px. |
| Both themes | P6-09-13 | `accessibility.spec.ts` runs every passport route in midnight and high-noon, desktop and mobile. Screenshots of nine passport pages at four widths in both themes: `visual.spec.ts` (#393). |
| No colour-only state | | Every status is words plus an icon (`StatusLabel`, `labels.ts`). `passport-pages.test.tsx` checks statuses as text. |
| WCAG 2.2 AA | | axe with `wcag22aa` on every passport route, in both themes. `contrast.test.ts` covers the theme tokens and the art label colours (added in #390). |

## Art

| Row | Task | Evidence |
| --- | --- | --- |
| All 29 SVGs parse | P6-09-11 | `art.test.ts` "the passport manifest" and each piece "parses, on its template's canvas". |
| Labels fit their zones at full size, no border overlap | P6-09-11 | `art.test.ts` keeps each label zone exactly as templated, with nothing painted over it, and checks the zones the page uses against the art files. `passport-exports.spec.ts` measures the live text in each zone with the loaded fonts, printed and at three screen widths, with the longest titles (#390). |
| Thumbnail symbol plus adjacent label | | Every piece is decorative (`alt=""`) beside its name in HTML: the stamps, seals and qualification lists in `PassportPages.tsx`, checked by `passport-pages.test.tsx` "shows six territory stamps" and "shows five route seals". |
| Print at actual size | P6-09-11 | `passport-exports.spec.ts` "a … card fits one 5.5 × 3.5 inch page". Approved by the owner at actual size (#391, item 2). |
| Loaded-font bounds and contrast | P6-09-11 | Bounds as above (`document.fonts.ready` first). Contrast: `art.test.ts` "has edges at least 3:1 against both page colours"; `contrast.test.ts` ink on paper and paper on cloth, at least 4.5:1. |

## Export

| Row | Evidence |
| --- | --- |
| Selected fields only; no identity or reflections by default | `portability.test.ts` "selective export and privacy preview", and "never writes the sync learner id or recovery code". `passport-tools.test.tsx` "leaves out name, reflections and details by default". |
| Escaped Markdown and HTML | `portability.test.ts` "escapes user text". `passport-tools.test.tsx` "writes a Markdown portfolio whose user text is escaped". Prints are React text nodes. |
| Letter, A4, A5 and cards without clipping | `passport-exports.spec.ts` "print layout": Letter, A4 and A5 for the passport and the longest qualification, and each card kind on one 5.5 × 3.5 inch page. |
| JSON round trip keeps provenance restrictions | `portability.test.ts` "round trip". `passport-exports.spec.ts` "a reflection, an export with it, a reset, and the file imported back". |

## Recommendations

| Row | Evidence |
| --- | --- |
| Deterministic ordering | `recommend.test.ts` "ranking", with 25 seeded shuffles. |
| Unavailable activities excluded | `recommend.test.ts` "excludes unavailable activities and destinations that produce no evidence", "only ever leaves out requirements no shipped destination offers". |
| Reason shown | `recommend.test.ts` "says why". `passport-pages.test.tsx` "suggests the first lesson of the first route seal, with the reason in words". |
| Fallback works | `recommend.test.ts` "falls back to the Trail Guide". `passport.spec.ts` "the Next Expedition opens the lesson it suggests". |

## Regression (P6-09-14)

| Row | Evidence |
| --- | --- |
| Vitest, lint, build and Playwright rerun | The commands table, above. |
| No changes to completion, labs or atlas semantics | `registry-baseline.test.ts` is unchanged by 7.6. Evidence adapters only read progress (`index.test.ts` "reads a worst-case year without writing to it"), and reset never touches it (`repository.test.ts` "never touches saved progress"). The Trail Guide's wording moved to its own file in #387 (`trail-guide-words.ts`); its rules and tests are unchanged. |
| The capstone gate decision is recorded | Gate F: no-go (`phase6-recommendations.md`). Deferred to #388, Phase 9 (decision #386, item 3). |

## Left open

- **#395:** screen reader support is not functional. The fix is shelved until a later stage, with no phase assigned yet.
- **Real printers:** physical paper and card stock, and other browsers' print dialogs. Everything above is Chromium print-to-PDF.
- **#372, item 7:** publishing. Until definitions are published nothing is earnable, so award issuance is tested with fixtures, not shipped definitions.
