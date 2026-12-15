// Authored definitions (7.6, issue 116): see docs/design/phase6-taxonomy.md.
// Data only. A published version never changes; a change is a new version.

import type { ConceptId } from "../../content/concepts";
import type { QualificationDefinition, Rule } from "./types";

const applied = (qualification: string, competency: ConceptId): Rule => ({
  type: "competency",
  id: `${qualification}/${competency}`,
  competency,
  level: "applied",
});

const labRun = (qualification: string, lessonSlug: string): Rule => ({
  type: "evidence",
  id: `${qualification}/lab/${lessonSlug}`,
  match: "lab-run-all-goals",
  items: [lessonSlug],
  atLeast: 1,
  distinct: "item",
});

const REVIEW =
  "Approved as a draft (decision issue 372); publication waits on the evaluator (issue 118) and the owner's sign-off.";
const ASSERTIONS =
  "Lab assertion outcomes are recorded with lab runs since issue 117; runs saved before then have none, so they can't show it.";
const COMPARISON =
  "The controlled comparison is derived from run history, as approved in decision issue 372.";

export const qualificationDefinitions: readonly QualificationDefinition[] = [
  {
    id: "Q-BR-001",
    version: 1,
    status: "draft",
    title: "Resilience Engineering",
    requirement: {
      type: "all",
      id: "Q-BR-001",
      children: [
        applied("Q-BR-001", "C-BR-01"),
        applied("Q-BR-001", "C-BR-02"),
        applied("Q-BR-001", "C-BR-03"),
        labRun("Q-BR-001", "recovery-stampede"),
        {
          type: "evidence",
          id: "Q-BR-001/probe-bound",
          match: "lab-assertions-held",
          items: ["recovery-stampede/probes-within-limit"],
          atLeast: 1,
          distinct: "item",
        },
        {
          type: "evidence",
          id: "Q-BR-001/comparison",
          match: "controlled-comparison",
          items: ["recovery-stampede"],
          atLeast: 1,
          distinct: "item",
        },
      ],
    },
    draftReasons: [REVIEW, ASSERTIONS, COMPARISON],
  },
  {
    id: "Q-PF-001",
    version: 1,
    status: "draft",
    title: "Data Integrity Engineering",
    requirement: {
      type: "all",
      id: "Q-PF-001",
      children: [
        applied("Q-PF-001", "C-PF-01"),
        applied("Q-PF-001", "C-PF-02"),
        applied("Q-PF-001", "C-PF-03"),
        // One committed effect per logical operation under response loss and retry: phantom-post's goals.
        labRun("Q-PF-001", "duplicate-writes"),
      ],
    },
    draftReasons: [REVIEW],
  },
  {
    id: "Q-DC-001",
    version: 1,
    status: "draft",
    title: "Concurrency Engineering",
    requirement: {
      type: "all",
      id: "Q-DC-001",
      children: [
        applied("Q-DC-001", "C-DC-01"),
        applied("Q-DC-001", "C-DC-02"),
        applied("Q-DC-001", "C-DC-03"),
        // No rider active when the scope exits: posse-stays-together's goals (modeled).
        labRun("Q-DC-001", "taskgroup"),
        {
          // The kit asks to tell modeled cancellation from real Python: also a runner-executed test.
          type: "evidence",
          id: "Q-DC-001/executed",
          match: "item-correct",
          items: [
            "adaptive-limits/test/adaptive_client_cancel_releases",
            "cache-creek/test/cache_creek_cancel_one_caller",
            "overloaded-outpost/test/overloaded_outpost_graceful_shutdown",
            "to-thread/test/to_thread_cancel_keeps_the_bound",
          ],
          atLeast: 1,
          distinct: "item",
        },
      ],
    },
    draftReasons: [REVIEW],
  },
  {
    id: "Q-SB-001",
    version: 1,
    status: "draft",
    title: "Distributed Communications",
    requirement: {
      type: "all",
      id: "Q-SB-001",
      children: [
        applied("Q-SB-001", "C-SB-01"),
        applied("Q-SB-001", "C-SB-02"),
        applied("Q-SB-001", "C-SB-03"),
        // Bounded amplification under dependency failure: retry-stampede's goals.
        labRun("Q-SB-001", "retries-and-shutdown"),
      ],
    },
    draftReasons: [REVIEW],
  },
  {
    id: "Q-LO-001",
    version: 1,
    status: "draft",
    title: "Observability & Diagnostics",
    requirement: {
      type: "all",
      id: "Q-LO-001",
      children: [
        applied("Q-LO-001", "C-LO-01"),
        applied("Q-LO-001", "C-LO-02"),
        applied("Q-LO-001", "C-LO-03"),
        // Restore the authored objectives after an incident: silent-outpost's goals.
        labRun("Q-LO-001", "green-dashboard"),
      ],
    },
    draftReasons: [REVIEW],
  },
  {
    id: "Q-FG-001",
    version: 1,
    status: "draft",
    title: "Python Systems Engineering",
    requirement: {
      type: "all",
      id: "Q-FG-001",
      children: [
        applied("Q-FG-001", "C-FG-01"),
        applied("Q-FG-001", "C-FG-02"),
        applied("Q-FG-001", "C-FG-03"),
        {
          // "Genuinely verified Python implementation and test results": runner-graded challenges,
          // in place of the kit's poisoned-dispatch lab, which models a queue and exercises no C-FG competency.
          type: "evidence",
          id: "Q-FG-001/python",
          match: "challenge-accepted",
          items: ["to-thread", "context-vars"],
          atLeast: 2,
          distinct: "item",
        },
      ],
    },
    draftReasons: [
      REVIEW,
      "Runner-graded Python challenges replace the kit's poisoned-dispatch lab: needs the owner's approval.",
    ],
  },
  {
    id: "Q-XT-001",
    version: 1,
    status: "draft",
    title: "Distributed Systems Reliability & Testing",
    requirement: {
      type: "all",
      id: "Q-XT-001",
      children: [
        applied("Q-XT-001", "C-XT-01"),
        applied("Q-XT-001", "C-XT-02"),
        applied("Q-XT-001", "C-XT-03"),
        applied("Q-XT-001", "C-XT-04"),
        applied("Q-XT-001", "C-XT-05"),
        applied("Q-XT-001", "C-XT-06"),
        // Distinct practical runs across resilience, integrity and diagnostics.
        labRun("Q-XT-001", "recovery-stampede"),
        labRun("Q-XT-001", "duplicate-writes"),
        labRun("Q-XT-001", "green-dashboard"),
        {
          type: "evidence",
          id: "Q-XT-001/comparison",
          match: "controlled-comparison",
          items: ["recovery-stampede", "duplicate-writes", "green-dashboard"],
          atLeast: 1,
          distinct: "item",
        },
        {
          // Authored invariants: every assertion of the three labs held.
          type: "evidence",
          id: "Q-XT-001/invariants",
          match: "lab-assertions-held",
          items: [
            "recovery-stampede/probes-within-limit",
            "recovery-stampede/closes-after-successes",
            "recovery-stampede/no-crashes",
            "recovery-stampede/ends-closed",
            "duplicate-writes/at-most-one-row",
            "duplicate-writes/original-outcome",
            "duplicate-writes/keeps-recording",
            "green-dashboard/p99-within-objective",
            "green-dashboard/objectives-met",
          ],
          atLeast: 9,
          distinct: "item",
        },
      ],
    },
    draftReasons: [REVIEW, ASSERTIONS, COMPARISON],
  },
];
