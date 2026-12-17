# 7.6 Field Passport interfaces (#91)

This covers P6-06-01 to P6-06-12, following DESIGN-FREEZE decisions 2, 15 and 29 as decided in #365 and #380. The pages are in `src/components/passport/`. They render from the evaluator (#118) over this browser's saved progress, and nothing is mocked.

Nothing can be earned yet: every definition is a draft until the owner signs off, and the pages say so.

## Routes (P6-06-01)

| Route | View |
|---|---|
| `/passport` | Overview, with the Next Expedition panel (#120, `phase6-recommendations.md`) |
| `/passport/territories` | Territory stamps |
| `/passport/competencies`, `/passport/competencies/:id` | Competency ledger, and its inspector |
| `/passport/qualifications`, `/passport/qualifications/:id` | Qualifications, and their inspector |
| `/passport/seals` | Route seals: the kit's "expeditions" view (#365, item 4) |
| `/passport/awards` | Award history (#380, item 3) |

- Every view deep-links, and back and forward work.
- An unknown id or path shows an accessible "Not in the passport" page with a link to the overview.
- No existing route changed.
- All passport code is lazy. The main bundle gains only the "Passport" header item and a loading message.
- "Passport" goes in the site header after Atlas (#365, item 1).
- `/passport/evidence/:id` and `/passport/exports` are #119's.

## What #380 added

- **Territory stamps:** every competency of the territory at Assessed or above (`src/passport/definitions/stamps.ts`).
- **Route seals:** every required lesson of the route completed and its quiz passed (`seals.ts`). This uses a new evidence match, `quiz-passed`.
- **Award kinds:** awards gain `stamp` and `seal`.
- **Recording:** `PassportProvider` records awards while a passport page is open, idempotently (#380, item 4).

## Layout (P6-06-10, -12)

**Section navigation:**
- From 1024px, a sidebar beside the page.
- From 768px, a row of tabs above it.
- Below 768px, the same links wrap, so nothing scrolls sideways at 320px.

**List and inspector pages:**
- From 1024px, the inspector sits beside the list.
- Below 1024px, opening an item shows its inspector alone, with a link back to the list.

**Both themes** use the existing tokens. **Print:** the section navigation is hidden. The printable passport and cards are #119's.

**Art** is decorative (`alt=""`), with the name and status always beside it as text.

**The site header.** Six items no longer fit on one row at 1024–1279px. Between 768px and 1279px the header links now use tighter side padding: 6px up to 1023px and 8px up to 1279px, instead of 12px. The header then behaves as it did before:
- one 64px row from 1024px;
- two rows at 768–1023px, as it already had with five items.

## States (P6-06-11)

| State | What the page says |
|---|---|
| Progress can't be read | A notice, and nothing is shown as met or missing |
| Storage unavailable | The passport works in memory and says nothing is saved |
| A newer or unreadable ledger | Left untouched, and nothing new is recorded |
| Storage full | A new award couldn't be recorded, and nothing recorded changed |
| No awards | Says so, and that every definition is still a draft |
| An affected award | Labelled "Affected", with what that means |
| An imported award | Labelled "imported, not verified here" |

## Copy review

Recorded for the acceptance criterion "no streaks, points, scarcity mechanics or certification language". I reviewed every string in `src/components/passport/` on 2026-12-15:
- **Certification:** the only mention is the record notice, which says the passport is *not* a certification: "Internal learning record. It reflects work saved in this browser and is not a certification; nothing here is verified by anyone else."
- **No game mechanics:** no streaks, points, XP, leaderboards, countdowns, scarcity or "unlock" wording.
- **Drafts:** every draft says "Draft: not yet earnable", and qualifications list why they're still drafts.
- **Statuses** are words: "Met", "Not met yet", "Not enough evidence yet", "Doesn't apply", "Not yet assessed".
- **Lessons stay open:** the overview says every lesson stays open whatever the passport says.

`passport-pages.test.tsx` renders every view and fails on certification, streak, points or scarcity wording.

## Verification

- **Unit tests:** 29 page and provider tests in `src/components/passport/`. They cover:
  - deep links and recovery from unknown ids;
  - history;
  - wide and narrow inspectors;
  - every state above;
  - automatic, idempotent recording, only for published definitions;
  - the copy review.
- **Browser tests:**
  - `e2e/passport.spec.ts`: the journey from the header, keyboard use, no overflow at 320, 768, 1024 and 1280px, and the payload budget;
  - axe and reflow checks for every view in `e2e/accessibility.spec.ts`;
  - both themes, desktop and mobile.
- **Payload:** the passport's own code is about 31 KB gzipped (pages 12 KB, layout 4 KB, definitions and evaluator 14 KB), inside #365's 60 KB with its art.

## Left for later

- **Visual baselines:** the header change alters every existing screenshot. Regenerating them waits on the owner (#381).
- **Manual screen reader pass:** like 7.5's #363, a person still needs to check the pages with a screen reader.
- **#119:** done; see [phase6-portability.md](phase6-portability.md).
- **#115:** label text, thumbnail and print checks of the art in place.
