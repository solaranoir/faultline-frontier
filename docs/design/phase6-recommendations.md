# 7.6 Next Expedition and the Meridian Blackout gate (#120)

This note covers two parts of #120:

- **Evidence-gap recommendations** (P6-08-01 to -05; DESIGN-FREEZE 12 and 27). These are built.
- **The conditional Operation Meridian Blackout capstone** (P6-08-06 to -10; DESIGN-FREEZE 9 and 28). Its Gate F audit is recorded below and the result is **no-go**, so only the specification ships.

The open points are in decision #386. Items 1, 2 and 4 are built as recommended there. Item 3 was decided as option C: the capstone is deferred until after the post–Phase 7 lesson revision, and is ticketed as #388.

## Recommendations

### What counts as a gap (P6-08-01)

`src/passport/recommendations/recommend.ts`, `evidenceGaps`.

The evaluator (#118) already says which requirements are open. `evidenceGaps` walks the current version of every route seal, territory stamp and qualification alongside its evaluation:

- **Skipped:** a requirement that is met, or that doesn't apply.
- **Competency rule:** it expands into the competency's levels up to the level required. Each level is walked once per credential.
- **Open evidence leaf:** each item or activity it still lacks is resolved to a destination:

| Evidence | Destination |
| --- | --- |
| Lesson completed, quiz passed, challenge accepted; quiz or challenge items | The lesson (`mission:<slug>`), if it has that quiz or challenge |
| Lab goals, every goal met, assertions held, controlled comparison | The lesson's lab (`lab:<labId>`) |
| Expedition tests | The expedition (`expedition:<slug>`) |

A destination gets one candidate per requirement, and the candidate lists everything that destination could still show for it.

There are two kinds of gap the learner can't act on. Both are kept as candidates that produce no evidence, and are never suggested:

- an `unavailable` rule;
- an item no shipped destination offers.

A test checks that every item in the shipped definitions resolves.

**Availability.** A destination can also be marked unavailable, through the same release-gating hook the Trail Guide has (`isAvailable`). Today nothing is gated, so every destination is available.

### Ranking (P6-08-02, -03)

The kit freezes the order as priority, then authored order, then destination id, then requirement id (`compareCandidates`). Only candidates that are available and produce evidence are ranked.

- **Priority** is the kind of credential the gap blocks: route seals 1, territory stamps 2, qualifications 3 (decision #386, item 1). The smaller, concrete commitments come first.
- **Authored order** is the depth-first position: definitions in their authored order, each requirement tree depth first, and each requirement's items in their authored order. A route's lessons are therefore suggested in route order.

`rankDestinations` lists each destination once, at the rank of its best candidate, and carries every requirement it would help with. The test suite checks that shuffling the candidates, or the evidence, never changes the result.

### Fallback (P6-08-04)

`nextExpedition` gives one of four results:

| Result | When |
| --- | --- |
| `evidence-gap` | Some gap can be acted on; carries the best destination and how many others could also help |
| `trail-guide` | No gap can be acted on; the 7.5 Trail Guide's suggestion (#112, no route selected) |
| `none` | Neither has a suggestion |
| `unknown` | Progress couldn't be read, or the definitions are invalid |

Unknown progress is never treated as empty.

### The panel (P6-08-05)

`NextExpeditionPanel` sits on the passport overview, below the summary, and is hidden in print. It shows:

- the destination;
- the reason in words: what the destination can show, which credential asks for it (linked, and marked draft while drafts remain), the competency and level when there is one, and the count so far;
- how many other requirements it serves, and how many other destinations could also help;
- one button to open it.

The fallback reuses the Trail Guide's own wording, which now lives in `src/components/atlas/trail-guide-words.ts`.

The panel never scores the learner or claims competency. With every definition still a draft, the reason says so.

### Limitations

- **Drafts drive the suggestions.** Every credential is still a draft (decision #372, item 7), so the suggestions point toward drafts. When some are published, decision #386, item 2, asks whether drafts should still count.
- **No priority across territories.** A learner working in one territory may still be pointed to the first route seal. Priority follows the authored order of credentials, not the learner's recent activity.
- **Truncated or summary evidence.** A gap the evaluator calls "not enough evidence" is still suggested, because doing the activity again produces fresh evidence.

## Gate F: capstone prerequisites audit (P6-06, P6-08-10)

Gate F has four conditions. Meridian Blackout may be implemented only if:

1. 7.4 orchestration works;
2. retention works;
3. replay works;
4. the assertion mapping has been reviewed.

Audited on 2026-12-16 against `phase_7a/7a.0` at b5ef6e4:

| Prerequisite | What exists | Verdict |
| --- | --- | --- |
| Orchestration | Each lab runs alone inside its lesson (`LabWorkspace`, the engine worker). Nothing sequences stages across labs, keeps an incident's state, or resumes a sequence after reload. | **Missing** |
| Retention | Each lesson keeps 20 runs (`MAX_LAB_RUNS`). Only the 10 most recent keep `assertions` and `workload` (#117). A capstone citing a run would lose its assertion states after 10 more runs. No capstone record type exists in the ledger. | **Partial** |
| Replay | Runs are deterministic. A saved run keeps its model version, seed, final controls, workload fingerprint and trace hash, and `src/engine/records/execute.ts` re-executes runs to judge assertions. The timeline replays a run read-only within a session. Golden traces exist for `phantom-post` only. | **Present**: re-execution works; golden coverage is 1 of 3 |
| Matched baseline and modified runs | The workload fingerprint and `controlled-comparison` evidence (decision #372, item 4) pair two runs of the same lab, version and seed with different controls. | **Present** |
| Assertion mapping reviewed | The three candidate labs have assertions, but no mapping from Meridian's stages to them has been reviewed. A proposed mapping is below. | **Missing**: needs the owner's review |

**Decision: no-go.** Two conditions fail: orchestration, and the reviewed assertion mapping. Retention is only partial.

Per the freeze, only the specification ships. No capstone code, route, record type or credential is added. Meridian Blackout is never part of a qualification, so nothing that can be earned depends on it.

**Deferred (decision #386, item 3).** The mapping is tied to version 1 of each lab, and the planned lesson revision may change them. #388 holds the follow-up. Revisit Gate F after both of these, once the revision is done:

- the owner approves the mapping (decision #386, item 3);
- orchestration and retention are built: a stage store in the ledger, and capstone records that pin their runs' assertion states.

## Operation Meridian Blackout: specification (P6-08-07 to -09)

A remote observatory with intermittent dependency failures, retry amplification, ambiguous writes and incomplete telemetry. It uses only existing 7.4 labs. There is no new engine and no arbitrary execution.

### Labs (reconciled ids)

| Kit candidate | Lab id | Lesson | Model | Role in the incident |
| --- | --- | --- | --- | --- |
| `silent-outpost` | `silent-outpost` | `green-dashboard` | `silent-outpost@1` | Incomplete telemetry: the average is green, the tail isn't |
| `half-open-stampede` | `half-open-stampede` | `recovery-stampede` | `half-open-stampede@1` | Intermittent dependency failure and retry amplification on recovery |
| `phantom-post` | `phantom-post` | `duplicate-writes` | `phantom-post@1` | Ambiguous writes: a lost answer and a retry |

### Stages

| # | Stage | What the learner does | Evidence kept | Scored |
| --- | --- | --- | --- | --- |
| 1 | Reconnaissance | Inspects the `silent-outpost` incident scenario's traces and telemetry | Which panels were opened (recorded, never judged) | No |
| 2 | Hypothesis | Writes what they think is failing, in text (at most 2,000 characters) | The text, as a self-reported record | **Never** |
| 3 | Reproduction | Runs each lab's `failure` scenario to completion | The runs' ids, model versions, seeds, workload fingerprints | Only that they completed |
| 4 | Mitigation | Changes supported controls only, within the labs' declared control ranges | The runs' final controls | No |
| 5 | Verification | For each lab, a matched pair: a baseline run and a modified run, same lab, model version, seed and workload | The pair, and each mapped assertion's state | By the rules below |
| 6 | Debrief | Fills in a structured report | The report, with provenance | **Never**: completeness is not correctness |

### Verification rules

- **Completed runs only.** A run that ran out of budget, errored, was cancelled or is incomplete cannot satisfy verification. Neither can an assertion that is `inconclusive` or `not-evaluated`.
- **Matched pairs.** The two runs must share lab, model version, seed and workload fingerprint. Their controls must differ.
- **Per lab:** the mapped assertions must fail or be missed in the baseline run, and hold in the modified run.
- **Pinned states.** Each assertion state is copied into the capstone record when verification is judged, with the run's id and trace hash, so later retention trimming can't erase it.
- **Reproducibility.** Re-executing either run from its record must reproduce its trace hash. If it doesn't, the verification is invalid and says so.

### Proposed assertion mapping (deferred: review against the revised labs in #388)

| Lab | Must hold in the modified run | Must be missed in the baseline run |
| --- | --- | --- |
| `silent-outpost` | `p99-within-objective`, `objectives-met` | `p99-within-objective` (incident scenario) |
| `half-open-stampede` | `probes-within-limit`, `closes-after-successes`, `no-crashes`, `ends-closed` | At least one of `probes-within-limit`, `no-crashes` (naive recovery) |
| `phantom-post` | `at-most-one-row`, `original-outcome`, `keeps-recording` | `at-most-one-row` (lost first answer, unprotected) |

### Structured debrief

The debrief has these fields:

- the incident summary;
- the hypothesis as first written;
- for each lab: the failure reproduced, the mitigation chosen and why;
- the verification result, filled in automatically from the pinned states;
- the limitations: what the models leave out, quoted from each assertion's `assumptions`;
- open questions.

Free-text fields are kept and exported with provenance, but never scored. A complete report says nothing about whether the verification passed: the two are shown separately.

### Cancellation and reload

- **Every stage is saved when it is entered or left**, through the ledger's compare-and-swap.
- **A cancelled or interrupted run is never verification evidence.** The stage stays open.
- **Reload** returns to the last saved stage. A lab run in progress at reload is discarded and must be run again; it is not resumed.
- **Starting over** keeps earlier capstone records as history.

### Credential

- The capstone insignia is `meridian-blackout` in the art manifest.
- It is never required for any qualification, including the initial cross-territory one, without review (DESIGN-FREEZE 28).
- When implemented, it starts as a draft like every other definition.
