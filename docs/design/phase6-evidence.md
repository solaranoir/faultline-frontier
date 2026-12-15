# 7.6 evidence registry and local ledger (#117)

This covers P6-04-01 to P6-04-14, following the kit's [EVIDENCE-PROVENANCE](phase6/docs/EVIDENCE-PROVENANCE.md) and [PERSISTENCE](phase6/docs/PERSISTENCE.md) as decided in #365 and #372. The code is in `src/passport/evidence/` and `src/passport/persistence/`. It has no UI yet: the passport pages are #91.

## Two parts

1. **Lab runs record more (#374).** Each saved run now records two more things:
   - its **assertion outcomes**, judged by re-executing the run when it finishes (#372 item 3);
   - a **workload fingerprint** of the faults it ran (#372 item 4).

   Only the 10 most recent runs per lab keep them, like quiz answers.
2. **The passport reads it (this part).** The adapters derive evidence from progress, and a small ledger holds what the passport must store itself.

## Evidence is derived, never copied

Each source has a pure, read-only adapter (#365 item 2). Nothing in `src/passport` writes progress.

| Task | Adapter | Source | Verification |
|---|---|---|---|
| P6-04-01 | `completionEvidence` | lesson and simulation completion | `recorded-completion` |
| P6-04-02 | `assessmentEvidence` | quiz answers, runner-graded challenge tests; warm-ups marked `warmUp` (#158) | `automated-assessment` |
| P6-04-03 | `labEvidence` | lab runs: goals | `experiment-replay` |
| P6-04-04 | `labEvidence`, `comparisonEvidence` | lab runs: assertions and workload; controlled comparisons | `experiment-replay` |
| P6-04-05 | `expeditionEvidence` | graded expedition stage runs, by content fingerprint | `automated-assessment` |
| P6-04-06 | `reflectionEvidence` | the ledger's reflections | `self-report` |

**Provenance** keeps three separate fields:
- **Origin:** only the adapters assign `native`. `relabelImported` forces any import to `imported` and `unverified`, and a reflection is always `reflection`.
- **Verification:** how the evidence was established, as in the table above.
- **Integrity:** a source the content no longer has is `unavailable`, for example a lab renamed since the run.

**Missing data is unknown:**
- An attempt past the detail cap has no `items`.
- A run saved before 7.6 has no `assertions` or `workload`.
- If progress couldn't be read, the index is `unknown`, not empty.

**Budget:** a worst-case year gives a few thousand records. The index keeps the newest 10,000 and says when it has dropped older ones.

## Identity and conflicts (P6-04-07, -08)

**Canonical id:** `kind:id:version:attempt`, with each part URI-encoded. A display title is never part of it.

**Older attempts without an id** can't be told apart, so each source gets one **conservative** record:
- it passes only if every attempt passed;
- an item passes only if it passed every time it was recorded;
- it takes the latest date.

**Records that share an id:**
- If the content is identical, they're duplicates and kept once.
- If it differs, they're **quarantined**. No winner is picked, and none of them counts.
- `mergeIncoming` is the core of the import preview (#119): it skips exact duplicates, never overwrites native evidence, and quarantines conflicts.

**Controlled comparison:** two completed runs that share these:
- lab;
- model version;
- seed;
- workload.

Their settings must differ, and the earlier run must have missed a goal while the later one met them all. Runs from before 7.6 can't be paired.

## The ledger (P6-04-09 to -14)

One `localStorage` key, `faultline-frontier:passport:v1`, holds the ledger (#365 item 3). It doesn't use the kit's IndexedDB, because the ledger holds tens of records, not 10,000:
- **awards**, one per definition version, each with the evidence ids it was earned with (the award service is #118);
- **reflections**, at most 20,000 characters each;
- **suppression tombstones**, which hide deleted derived evidence.

| Kit requirement | How |
|---|---|
| Atomic commits | The whole ledger is written with one `setItem`, so a failed write changes nothing |
| Unique awards, multi-tab safe | `definitionId@version` is unique in the schema, and `recordAward` is idempotent. A commit names the revision it read and is refused as `stale` if another tab has committed since. The `storage` event tells other tabs |
| Migrations; unknown version aborts | Older versions migrate step by step and are written back. A newer or unreadable ledger turns the repository **read-only** and is never overwritten |
| Quota rolls back | A quota error refuses the commit, and the stored ledger is unchanged |
| Volatile mode | When storage can't be used at all, the ledger lives in memory and reports `volatile`. #91 must label it and make no durable award claim |
| Deletion | A reflection's text is removed. Derived evidence gets a tombstone, and progress is untouched. Any award that cited the evidence is marked `affected`, and the reference is redacted (counted in `redacted`) |
| Reset | Clears the ledger and returns what was stored, so it can be saved first. `RESET_EXPLANATION` says derived evidence will come back from progress |
| Budget | 256 KB for the ledger. A commit over it is refused |

## Left for later tickets

- **#118 (evaluator and award records):**
  - match `EvidenceMatch` rules against the index;
  - exclude warm-ups, unavailable, quarantined and non-completed runs;
  - apply version-specific rules;
  - record awards through `recordAward`.
- **#119 (archive, import/export and print):** the import preview and commit UI on top of `mergeIncoming`, a JSON backup on reset and deletion, and the exports.
- **#91 (passport interfaces):** the labels for the volatile and read-only modes, and the deletion and reset UI.
