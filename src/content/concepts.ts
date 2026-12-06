/**
 * The concept set (ADR 0004 §5): the 24 competencies drafted in the 7.6 kit
 * (docs/design/phase6/docs/competency-inventory.csv), adopted as a draft on
 * #164. IDs are stable from now on; titles and groupings may still change
 * through review. Nothing here is a published award or a verification claim.
 */

export const CONCEPT_SET_STATUS = "draft" as const;

export const TERRITORIES = {
  "breaker-ridge": "Breaker Ridge",
  "phantom-flats": "Phantom Flats",
  "deadlock-canyon": "Deadlock Canyon",
  "signal-basin": "Signal Basin",
  "the-last-outpost": "The Last Outpost",
  "the-forge": "The Forge",
  "cross-territory": "Cross-territory",
} as const;

export type Territory = keyof typeof TERRITORIES;

export const concepts = [
  { id: "C-BR-01", title: "Circuit breaker behaviour", territory: "breaker-ridge" },
  { id: "C-BR-02", title: "Graceful degradation", territory: "breaker-ridge" },
  { id: "C-BR-03", title: "Recovery verification", territory: "breaker-ridge" },
  { id: "C-PF-01", title: "Idempotency", territory: "phantom-flats" },
  { id: "C-PF-02", title: "Transaction safety", territory: "phantom-flats" },
  { id: "C-PF-03", title: "Consistency guarantees", territory: "phantom-flats" },
  { id: "C-DC-01", title: "Structured concurrency", territory: "deadlock-canyon" },
  { id: "C-DC-02", title: "Cancellation", territory: "deadlock-canyon" },
  { id: "C-DC-03", title: "Contention and race analysis", territory: "deadlock-canyon" },
  { id: "C-SB-01", title: "Retry and backoff policies", territory: "signal-basin" },
  { id: "C-SB-02", title: "Timeout management", territory: "signal-basin" },
  { id: "C-SB-03", title: "Delivery semantics", territory: "signal-basin" },
  { id: "C-LO-01", title: "Metrics interpretation", territory: "the-last-outpost" },
  { id: "C-LO-02", title: "Trace and log correlation", territory: "the-last-outpost" },
  { id: "C-LO-03", title: "Incident diagnosis", territory: "the-last-outpost" },
  { id: "C-FG-01", title: "Asynchronous programming", territory: "the-forge" },
  { id: "C-FG-02", title: "Runtime behaviour", territory: "the-forge" },
  { id: "C-FG-03", title: "Automated testing", territory: "the-forge" },
  { id: "C-XT-01", title: "Fault modelling", territory: "cross-territory" },
  { id: "C-XT-02", title: "Invariant design", territory: "cross-territory" },
  { id: "C-XT-03", title: "Reproducible experimentation", territory: "cross-territory" },
  { id: "C-XT-04", title: "Mitigation evaluation", territory: "cross-territory" },
  { id: "C-XT-05", title: "Distributed failure diagnosis", territory: "cross-territory" },
  { id: "C-XT-06", title: "Reliability test design", territory: "cross-territory" },
] as const satisfies readonly { id: string; title: string; territory: Territory }[];

export type ConceptId = (typeof concepts)[number]["id"];

export const conceptsById: ReadonlyMap<string, (typeof concepts)[number]> = new Map(
  concepts.map((concept) => [concept.id, concept])
);
