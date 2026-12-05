# Design

- [Faultline Frontier Design & Implementation Playbook](Faultline_Frontier_Design_and_Implementation_Playbook.pdf) (December 2026): the "Frontier Modernism" visual and experience redesign.
  - Pages 1–8 are the concept brief and renderings.
  - Pages 9–18 are the implementation playbook: tokens and themes, landing and lesson pages, territories, the fault-injection lab, the Field Passport, verification, and assets.

The redesign is planned as Phase 7 and tracked in #81. The playbook calls its names, dimensions, and component interfaces proposed defaults; confirm them against the code before implementing. Where a rendering and the written specification disagree, the written specification takes precedence.

## Coordinating-agent kits (Phase 7.1–7.6)

Each kit turns one playbook phase into a design freeze, component contracts, agent briefs, a task tracker, a test matrix, starter code and assets. Kit "Phase N" is sub-phase **7.N** of the redesign. Start each one at its `README.md` (and `START-HERE-PROMPT.md` where present).

| Sub-phase | Kit | Start here | Freeze | Tracker |
|---|---|---|---|---|
| 7.1 Visual identity | [phase1](phase1/) | [README](phase1/README.md), [checklist](phase1/docs/AGENT-CHECKLIST.md) | tokens in [styles/tokens.json](phase1/styles/tokens.json) | [phase1-tracker.csv](phase1/docs/phase1-tracker.csv) (35 tasks) |
| 7.2 Frontier Headquarters (home page) | [phase2](phase2/) | [README](phase2/README.md) | [DESIGN-FREEZE](phase2/docs/DESIGN-FREEZE.md) | [phase2-tracker.csv](phase2/docs/phase2-tracker.csv) (41 tasks) |
| 7.3 Frontier Field Manuals (lesson workspace) | [phase3](phase3/) | [START-HERE](phase3/START-HERE-PROMPT.md) | [DESIGN-FREEZE](phase3/docs/DESIGN-FREEZE.md) | [phase3-tracker.csv](phase3/docs/phase3-tracker.csv) (60 tasks) |
| 7.4 Fault Injection Labs | [phase4](phase4/) | [START-HERE](phase4/START-HERE-PROMPT.md) | [DESIGN-FREEZE](phase4/docs/DESIGN-FREEZE.md) | [phase4-tracker.csv](phase4/docs/phase4-tracker.csv) (96 tasks) |
| 7.5 Frontier Territories (atlas) | [phase5](phase5/) | [START-HERE](phase5/START-HERE-PROMPT.md) | [DESIGN-FREEZE](phase5/docs/DESIGN-FREEZE.md) | [phase5-tracker.csv](phase5/docs/phase5-tracker.csv) (84 tasks) |
| 7.6 Field Passport | [phase6](phase6/) | [START-HERE](phase6/START-HERE-PROMPT.md) | [DESIGN-FREEZE](phase6/docs/DESIGN-FREEZE.md) | [phase6-tracker.csv](phase6/docs/phase6-tracker.csv) (106 tasks) |

Read these before using the kits:

- **The GitHub issues are the work ledger.** Each kit workstream has one issue under #81 with its tracker IDs as a checklist. Update the issue, not the CSV.
- **Inventories are historical.** The kits were built from a December 4 content snapshot (34 lessons) without access to the running app. Lesson IDs, counts, territory assignments, pilot labs, expeditions and qualifications are candidates to reconcile against `src/content/registry.ts` at implementation time.
- **Starter code is reference only.** It is not wired into the app, is not covered by the repo's lint or tests, and must be adapted to existing conventions.
- **Reference boards are conceptual.** Their numbers, controls and links are fictional. Written freezes and contracts win over images.
- **Later kits supersede the earlier mockup tickets.** Where a kit contradicts an earlier Phase 7 ticket (theme, fonts, art format, territories, passport scope), the kit's freeze wins.
- **No fonts are bundled.** Fraunces, Inter and IBM Plex Mono must be obtained under their open licenses and self-hosted.
