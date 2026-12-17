/**
 * URLs of the commissioned Field Passport art (issue 115). The art is
 * decorative: every name and status is HTML text beside it. Imported so the
 * build fingerprints it; it loads only on passport routes.
 */
const files = import.meta.glob<string>("../../../docs/design/phase6/passport-art/art/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

/** The art file for a piece, by its manifest id (`stamp-breaker-ridge`, `qualification-br`, …). */
export function passportArt(id: string): string | undefined {
  return files[`../../../docs/design/phase6/passport-art/art/${id}.svg`];
}

/** Qualification ids map to their shield: Q-BR-001 → qualification-br. */
export const qualificationArtId = (qualificationId: string) => `qualification-${qualificationId.split("-")[1]?.toLowerCase() ?? ""}`;

/** Competency endorsements use their territory's endorsement art; cross-territory ones have none. */
export const endorsementArtId = (domain: string) => `endorsement-${domain}`;

/**
 * A label zone: the rect the art leaves clear for live text (artist brief,
 * rule 3), in the art's own units. The cover's title and the cards' text are
 * set there.
 */
export type LabelZone = { x: number; y: number; width: number; height: number; canvas: readonly [number, number] };

export const COVER_LABEL_ZONE: LabelZone = { x: 28, y: 228, width: 184, height: 64, canvas: [240, 340] };
export const CARD_LABEL_ZONE: LabelZone = { x: 164, y: 24, width: 232, height: 222, canvas: [420, 270] };
