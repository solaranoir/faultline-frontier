/**
 * Primary navigation lists only routes that exist (issue 73): the Trail, the
 * Frontier Atlas (7.5; after the Trail, issue 348), the Field Passport (7.6;
 * after the Atlas, issue 365), the Bounty Board
 * (Phase 4), the Marshal's Log (Phase 5) and the Field Reference. Later sub-phases add their own items when their routes ship;
 * issue 72 decides which. The site footer repeats the same links (issue 229).
 */
export const NAV_ITEMS = [
  { to: "/", label: "Trail", end: true },
  { to: "/atlas", label: "Atlas", end: false },
  { to: "/passport", label: "Passport", end: false },
  { to: "/bounties", label: "Bounty Board", end: false },
  { to: "/log", label: "Marshal's Log", end: false },
  { to: "/reference", label: "Field Reference", end: false },
] as const;
