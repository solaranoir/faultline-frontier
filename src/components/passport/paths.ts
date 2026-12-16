/** Passport routes (decision issue 365, item 1; award history: decision issue 380, item 3). */
export const PASSPORT_PATH = "/passport";
export const STAMPS_PATH = "/passport/territories";
export const COMPETENCIES_PATH = "/passport/competencies";
export const QUALIFICATIONS_PATH = "/passport/qualifications";
export const SEALS_PATH = "/passport/seals";
export const AWARDS_PATH = "/passport/awards";

export const competencyPath = (id: string) => `${COMPETENCIES_PATH}/${encodeURIComponent(id)}`;
export const qualificationPath = (id: string) => `${QUALIFICATIONS_PATH}/${encodeURIComponent(id)}`;

/** The passport's sections, in navigation order. */
export const PASSPORT_SECTIONS = [
  { to: PASSPORT_PATH, label: "Overview", end: true },
  { to: STAMPS_PATH, label: "Territory stamps", end: false },
  { to: COMPETENCIES_PATH, label: "Competency ledger", end: false },
  { to: QUALIFICATIONS_PATH, label: "Qualifications", end: false },
  { to: SEALS_PATH, label: "Route seals", end: false },
  { to: AWARDS_PATH, label: "Award history", end: false },
] as const;
