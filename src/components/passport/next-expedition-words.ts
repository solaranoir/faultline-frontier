import type { EvidenceMatch } from "../../passport/definitions";
import type { Activity, GapReason } from "../../passport/recommendations";

/** The Next Expedition's words (issue 120). Nothing here claims competency or scores anyone. */

export const NEXT_EXPEDITION_WORDS = {
  kicker: "Evidence you don't have yet",
  unknown: "Progress unavailable, so there's no suggestion. Every lesson is still open.",
  none: "Nothing to suggest right now: every requirement here is met, or waiting on content that isn't out yet.",
  fallback: "No open requirement can be worked on right now, so this is the Trail Guide's suggestion.",
  open: { mission: "Open the mission", lab: "Open the lab", expedition: "Open the expedition" },
} as const;

const KIND: Readonly<Record<GapReason["credential"]["kind"], string>> = {
  seal: "route seal",
  stamp: "territory stamp",
  qualification: "qualification",
};

/** "the draft Surviving the Cascade route seal". */
export const credentialPhrase = (credential: GapReason["credential"]) => `the ${credential.draft ? "draft " : ""}${credential.title} ${KIND[credential.kind]}`;

const ITEM_CORRECT: Readonly<Record<Activity, string>> = {
  lesson: "correct answers in this lesson",
  quiz: "correct answers to this lesson's quiz questions",
  challenge: "passing tests in this lesson's challenge",
  lab: "lab goals met in a completed run",
  expedition: "passing tests on this expedition",
};

const WANTED: Readonly<Record<Exclude<EvidenceMatch, "item-correct">, string>> = {
  "lesson-completed": "this lesson completed",
  "quiz-passed": "this lesson's quiz passed",
  "challenge-accepted": "an accepted solution to this lesson's challenge",
  "lab-run-all-goals": "a completed run of this lab that meets every goal",
  "lab-assertions-held": "a completed run of this lab in which its checks hold",
  "controlled-comparison": "a controlled comparison: a run that misses a goal, then one with the same seed and changed controls that meets them all",
};

/** What the destination can show, as a noun phrase. */
export const evidenceWanted = (match: EvidenceMatch, activity: Activity) => (match === "item-correct" ? ITEM_CORRECT[activity] : WANTED[match]);
