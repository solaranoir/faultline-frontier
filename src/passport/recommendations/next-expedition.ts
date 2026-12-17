import type { Recommendation } from "../../atlas/trail-guide";
import { evidenceGaps, rankDestinations, type GapInput, type Suggestion } from "./recommend";

/**
 * The Next Expedition (issue 120, P6-08-04): the best evidence-gap
 * suggestion, or, when no gap can be acted on, the Trail Guide's. Unknown
 * progress or invalid definitions give no suggestion at all: unknown is
 * never treated as empty.
 */
export type NextExpedition =
  | { kind: "unknown" }
  | { kind: "evidence-gap"; suggestion: Suggestion; others: number }
  | { kind: "trail-guide"; recommendation: Recommendation }
  | { kind: "none" };

export function nextExpedition(input: GapInput & { fallback: () => Recommendation | undefined }): NextExpedition {
  if (input.evaluation.status !== "known") return { kind: "unknown" };
  const ranked = rankDestinations(evidenceGaps(input));
  if (ranked.length > 0) return { kind: "evidence-gap", suggestion: ranked[0], others: ranked.length - 1 };
  const recommendation = input.fallback();
  return recommendation ? { kind: "trail-guide", recommendation } : { kind: "none" };
}
