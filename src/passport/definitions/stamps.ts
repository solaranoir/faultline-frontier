// Authored definitions (7.6, issue 91; decision issue 380, item 1).
// Data only. A published version never changes; a change is a new version.

import type { ConceptId } from "../../content/concepts";
import type { Rule, StampDefinition } from "./types";

const assessed = (stamp: string, competency: ConceptId): Rule => ({
  type: "competency",
  id: `${stamp}/${competency}`,
  competency,
  level: "assessed",
});

const REASON = "Proposed in decision issue 380 (item 1); publication waits on the owner's sign-off.";

/** One stamp per territory: every competency of the territory at Assessed or above. */
export const stampDefinitions: readonly StampDefinition[] = [
  {
    id: "stamp-breaker-ridge",
    version: 1,
    status: "draft",
    title: "Breaker Ridge",
    territory: "breaker-ridge",
    requirement: {
      type: "all",
      id: "stamp-breaker-ridge",
      children: [
        assessed("stamp-breaker-ridge", "C-BR-01"),
        assessed("stamp-breaker-ridge", "C-BR-02"),
        assessed("stamp-breaker-ridge", "C-BR-03"),
      ],
    },
    draftReasons: [REASON],
  },
  {
    id: "stamp-signal-basin",
    version: 1,
    status: "draft",
    title: "Signal Basin",
    territory: "signal-basin",
    requirement: {
      type: "all",
      id: "stamp-signal-basin",
      children: [
        assessed("stamp-signal-basin", "C-SB-01"),
        assessed("stamp-signal-basin", "C-SB-02"),
        assessed("stamp-signal-basin", "C-SB-03"),
      ],
    },
    draftReasons: [REASON],
  },
  {
    id: "stamp-deadlock-canyon",
    version: 1,
    status: "draft",
    title: "Deadlock Canyon",
    territory: "deadlock-canyon",
    requirement: {
      type: "all",
      id: "stamp-deadlock-canyon",
      children: [
        assessed("stamp-deadlock-canyon", "C-DC-01"),
        assessed("stamp-deadlock-canyon", "C-DC-02"),
        assessed("stamp-deadlock-canyon", "C-DC-03"),
      ],
    },
    draftReasons: [REASON],
  },
  {
    id: "stamp-phantom-flats",
    version: 1,
    status: "draft",
    title: "Phantom Flats",
    territory: "phantom-flats",
    requirement: {
      type: "all",
      id: "stamp-phantom-flats",
      children: [
        assessed("stamp-phantom-flats", "C-PF-01"),
        assessed("stamp-phantom-flats", "C-PF-02"),
        assessed("stamp-phantom-flats", "C-PF-03"),
      ],
    },
    draftReasons: [REASON],
  },
  {
    id: "stamp-the-forge",
    version: 1,
    status: "draft",
    title: "The Forge",
    territory: "the-forge",
    requirement: {
      type: "all",
      id: "stamp-the-forge",
      children: [
        assessed("stamp-the-forge", "C-FG-01"),
        assessed("stamp-the-forge", "C-FG-02"),
        assessed("stamp-the-forge", "C-FG-03"),
      ],
    },
    draftReasons: [REASON],
  },
  {
    id: "stamp-the-last-outpost",
    version: 1,
    status: "draft",
    title: "The Last Outpost",
    territory: "the-last-outpost",
    requirement: {
      type: "all",
      id: "stamp-the-last-outpost",
      children: [
        assessed("stamp-the-last-outpost", "C-LO-01"),
        assessed("stamp-the-last-outpost", "C-LO-02"),
        assessed("stamp-the-last-outpost", "C-LO-03"),
      ],
    },
    draftReasons: [REASON],
  },
];
