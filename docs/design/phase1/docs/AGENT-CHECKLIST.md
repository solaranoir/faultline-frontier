# Phase 1 agent implementation checklist

Source: Design and Implementation Playbook pp. 9–10, 16–18; supplied content.zip. Phase 1 is visual identity only. Do not implement new routes, territory map, new simulation behavior, hero layout or passport. CSS is a starter, not a patch against the unseen frontend.

## Audit

- [ ] **P1-01 Inspect app and baseline** — Record package scripts, Tailwind version, routes, components, progress storage, screenshots and test results. Dependency: none.

## Tokens

- [ ] **P1-02 Integrate semantic CSS tokens** — Both themes resolve all tokens; no raw brand hex in shared UI. Dependency: P1-01.

## Foundation

- [ ] **P1-03 Theme preference** — System default, explicit High Noon/Midnight Watch, persistence and reload; no flash where feasible. Dependency: P1-02.
- [ ] **P1-04 Font setup** — Fraunces 700–800, Inter 400–700, IBM Plex Mono 400–500; verify license and load strategy; fallback tested. Dependency: P1-02.
- [ ] **P1-05 Spacing and surfaces** — 4px scale; 12–16px radius; 16–24px padding; 75ch reading width. Dependency: P1-02.
- [ ] **P1-06 Accessibility primitives** — Focus ring, skip link, reduced motion, accessible names and contrast checks. Dependency: P1-02.

## Typography

- [ ] **P1-07 Hero title** — 40–64px responsive, 1.05 line height. Dependency: P1-02.
- [ ] **P1-08 Lesson title** — 32–44px, 1.15; long titles wrap. Dependency: P1-02.
- [ ] **P1-09 Section headings** — 24–28px, semantic h2/h3 order. Dependency: P1-02.
- [ ] **P1-10 Card title** — 20px/1.35, no truncation. Dependency: P1-02.
- [ ] **P1-11 Body and summary** — 17px/1.7 prose; 16px controls; 75ch max. Dependency: P1-02.
- [ ] **P1-12 Metadata and eyebrow** — 13px mono, readable case and spacing. Dependency: P1-02.
- [ ] **P1-13 Code and telemetry** — 14px mono, tabular metrics, preserve whitespace and scroll locally. Dependency: P1-02.
- [ ] **P1-14 Caption and helper** — 13–14px, contrast verified. Dependency: P1-02.

## Shared UI

- [ ] **P1-15 Brand lockup and favicon** — Live product text plus mark; no flattened text; favicon installed. Dependency: P1-02.
- [ ] **P1-16 Header and nav** — Existing routes only; current page, keyboard, mobile wrapping. Dependency: P1-02.
- [ ] **P1-17 Breadcrumb/back link** — Preserve route and browser history. Dependency: P1-02.
- [ ] **P1-18 Buttons** — Primary, secondary, tertiary/icon; hover focus pressed disabled loading. Dependency: P1-02.
- [ ] **P1-19 Theme toggle** — Accessible name, selected state and persistence. Dependency: P1-02.
- [ ] **P1-20 Panel/card primitive** — Surface, border, padding; no fixed height. Dependency: P1-02.
- [ ] **P1-21 Metadata chips** — Category, difficulty, duration; text not color alone. Dependency: P1-02.
- [ ] **P1-22 Progress bar** — Accessible name/value, zero and full, no fabricated counts. Dependency: P1-02.
- [ ] **P1-23 Objective/prerequisite list** — Semantic list; long lines wrap. Dependency: P1-02.
- [ ] **P1-24 Callout** — Tip, important, warning variants with visible label/icon. Dependency: P1-02.
- [ ] **P1-25 Code block** — Python and SQL; explanation, copy feedback, local overflow. Dependency: P1-02.
- [ ] **P1-26 Quiz controls** — Radio, checkbox, true/false; selected, correct, incorrect, disabled; preserve grading. Dependency: P1-02.
- [ ] **P1-27 Simulation primitives** — State label, metric tile, step controls and explanation; preserve step logic. Dependency: P1-02.
- [ ] **P1-28 Challenge primitives** — Editor shell, instructions, run/submit/reset, public results, hidden-test confidentiality. Dependency: P1-02.
- [ ] **P1-29 Feedback and empty states** — Loading, error, success, empty, disabled; announce dynamic feedback. Dependency: P1-02.
- [ ] **P1-30 Links and icon buttons** — Accessible labels, focus, 44px target where practical. Dependency: P1-02.
- [ ] **P1-31 Responsive layout shell** — 360/768/1024/1440 widths, 200% zoom; no page overflow. Dependency: P1-02.

## Verification

- [ ] **P1-32 Asset integration** — SVG mark/favicon/icons; contour only decorative; hero staged for Phase 2. Dependency: P1-01.
- [ ] **P1-33 Representative content checks** — Circuit breaker, Last Item, Two-Version, Stale Marshal, TaskGroup; quiz types and SQL. Dependency: P1-01.
- [ ] **P1-34 Regression and accessibility** — Run existing scripts; keyboard, contrast, theme persistence, no changed IDs or completion semantics. Dependency: P1-01.
- [ ] **P1-35 Review and signoff** — Attach screenshots both themes and widths; record test outputs and unresolved issues. Dependency: P1-01.

