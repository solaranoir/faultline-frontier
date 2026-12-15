import { z } from "zod";

import { TERRITORY_IDS } from "./territories";

/**
 * Shapes for the curriculum graph (7.5, #88; contracts approved in #348).
 * These check structure only. References, evidence and prerequisite cycles
 * are checked against the real registries by `validateAtlas` in graph.ts.
 */

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const conceptId = z.string().regex(/^C-[A-Z]{2}-\d{2}$/);

export const TerritoryIdSchema = z.enum(TERRITORY_IDS);

/** Node ids are namespaced by kind, so a lesson and a lab may share a slug. */
export const NodeIdSchema = z.string().regex(/^(concept|mission|lab):[A-Za-z0-9-]+$/);

/**
 * A node references exactly one existing item. Missions and labs have one
 * primary territory. A concept has its home territory from concepts.ts, or
 * null for the six cross-territory concepts (`C-XT-*`).
 */
export const NodeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("concept"), id: NodeIdSchema, conceptId, territoryId: TerritoryIdSchema.nullable() }).strict(),
  z.object({ kind: z.literal("mission"), id: NodeIdSchema, lessonSlug: slug, territoryId: TerritoryIdSchema }).strict(),
  z.object({ kind: z.literal("lab"), id: NodeIdSchema, labId: slug, lessonSlug: slug, territoryId: TerritoryIdSchema }).strict(),
]);

export const RELATIONSHIPS = [
  "recommended-prerequisite",
  "related",
  "mitigates",
  "contrasts",
  "applied-in",
  "extends",
] as const;

export const RelationshipSchema = z.enum(RELATIONSHIPS);

/** `related` and `contrasts` have no direction: each pair is stored once, in canonical order. */
export const SYMMETRIC: ReadonlySet<Relationship> = new Set(["related", "contrasts"]);

/**
 * Where an edge comes from. `lesson-prerequisite` and `concept-map` edges
 * are derived from content that is already reviewed; `editorial` edges are
 * authored for the atlas and need the owner's review of their meaning.
 */
export const EdgeSourceSchema = z.enum(["lesson-prerequisite", "concept-map", "editorial"]);

export const EdgeSchema = z
  .object({
    id: z.string().min(1),
    from: NodeIdSchema,
    to: NodeIdSchema,
    relationship: RelationshipSchema,
    explanation: z.string().trim().min(1),
    /** Lesson slugs that show the relationship. */
    evidence: z.array(slug).min(1),
    source: EdgeSourceSchema,
  })
  .strict();

export const GraphSchema = z.object({ nodes: z.array(NodeSchema), edges: z.array(EdgeSchema) }).strict();

const unit = z.number().min(0).max(1);

/**
 * Where a node is drawn on one map. Coordinates are normalised to that map's
 * viewBox. Placements are authored, never derived from graph layout.
 */
export const PlacementSchema = z
  .object({
    nodeId: NodeIdSchema,
    mapId: TerritoryIdSchema,
    x: unit,
    y: unit,
    labelAnchor: z.enum(["left", "right", "top", "bottom"]),
    minDetailLevel: z.enum(["overview", "territory"]),
  })
  .strict();

/** An Atlas Route (#244): an ordered, curated path through existing missions. */
export const RouteSchema = z
  .object({
    id: slug,
    title: z.string().trim().min(1),
    objective: z.string().trim().min(1),
    rationale: z.string().trim().min(1),
    required: z
      .array(z.object({ lessonSlug: slug, rationale: z.string().trim().min(1) }).strict())
      .min(1)
      .refine((steps) => new Set(steps.map((step) => step.lessonSlug)).size === steps.length, {
        message: "a route must not repeat a mission",
      }),
    /** Shipped labs to try alongside. Never counted in route progress. */
    supplementaryLabs: z.array(z.object({ labId: slug, rationale: z.string().trim().min(1) }).strict()),
  })
  .strict();

export const ConceptDefinitionSchema = z.object({ conceptId, definition: z.string().trim().min(20) }).strict();

export type AtlasNode = z.infer<typeof NodeSchema>;
export type NodeKind = AtlasNode["kind"];
export type Relationship = z.infer<typeof RelationshipSchema>;
export type AtlasEdge = z.infer<typeof EdgeSchema>;
export type AtlasGraph = z.infer<typeof GraphSchema>;
export type Placement = z.infer<typeof PlacementSchema>;
export type AtlasRoute = z.infer<typeof RouteSchema>;
