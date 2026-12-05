# Faultline Frontier / Phase 1 kit

Start with docs/AGENT-CHECKLIST.md and phase1-tracker.csv. All agent tasks are unstarted; asset files are supplied drafts. Copy only after reviewing repository conventions. No application source has been modified.

## Assets
- frontier-mark.svg, favicon.svg: original vector compass-star identity; pair with live text Faultline Frontier.
- contour-pattern.svg: decorative outer-surface texture, never behind prose/code.
- icon-*.svg: 16 editable line icons, currentColor when inline; use existing icon library instead if already installed. Decorative icons aria-hidden; label controls.
- frontier-hero.webp: optimized existing illustration, staged for Phase 2; not required for Phase 1 layout.
- *-reference.webp: original conceptual renderings, reference only, not UI assets.
- styles/frontier.css and tokens.json: proposed semantic tokens and starter classes. Use existing Tailwind version and naming conventions. No fonts bundled; agent must obtain licensed fonts or use fallbacks.
- preview.html: standalone style specimen; no application logic or external dependencies. Font fallbacks used until fonts are installed.

## Agent workflow
1. Audit full repo and baseline tests before changing files.
2. Integrate tokens, fonts, theme preference and primitives; preserve current dark experience as system preference dictates.
3. Apply primitives to existing routes without new layout or behavior. Keep all registry IDs, quiz grading, simulation steps, challenge execution and progress semantics.
4. Test both themes and representative content. Update tracker status (Not started / In progress / Review / Done / Blocked), evidence and PR per task. Done requires acceptance evidence.

## Source-specific constraints
34 lesson, simulation and quiz files; 14 standalone challenge files plus at least one challenge embedded in circuit-breaker.ts. Do not infer challenge availability from file count: use registry references. Content has text, code, callout and an embedded knowledge check. Callout variants tip, important, warning. Quiz types single-choice, multiple-choice, true-false. Long lessons and titles must wrap; code scrolls locally. Counts are source-file inventory, not runtime execution.

## Scope decisions
Fraunces selected from playbook alternatives; system preference default proposed. Semantic shades differ from raw palette for contrast. No new lesson art, territory patches or interactive lab behavior in Phase 1. Existing hero and references included for continuity. Verify actual rendered contrast and accessibility; no app build or tests possible with content-only archive.
