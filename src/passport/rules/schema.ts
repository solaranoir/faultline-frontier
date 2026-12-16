import { z } from "zod";

import { TERRITORY_IDS } from "../../content/atlas/territories";
import { concepts, type ConceptId } from "../../content/concepts";
import { LEVELS, type CompetencyDefinition, type QualificationDefinition, type Rule, type SealDefinition, type StampDefinition } from "../definitions/types";
import { MAX_RULE_DEPTH, MAX_RULE_NODES } from "./validate";

/**
 * Strict schemas for definitions (7.6, issue 118; P6-05-01 and -02). The
 * shipped definitions are code, but a definition can also arrive from
 * outside (an import, a future authoring tool), so it is bounded before the
 * recursive parse: depth, node count and size are checked with an explicit
 * stack, and only then does zod see it. Unknown keys are rejected.
 */

/** A definition larger than this is refused before parsing. */
export const MAX_DEFINITION_BYTES = 256 * 1024;

const Id = z.string().min(1).max(128);
const conceptIds = concepts.map((concept) => concept.id) as [ConceptId, ...ConceptId[]];
const applicable = { applicable: z.literal(false).optional() };

export const RuleSchema: z.ZodType<Rule> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z
      .object({
        type: z.literal("evidence"),
        id: Id,
        match: z.enum(["lesson-completed", "item-correct", "lab-run-all-goals", "challenge-accepted", "lab-assertions-held", "quiz-passed", "controlled-comparison"]),
        items: z.array(z.string().min(1).max(256)).min(1).max(MAX_RULE_NODES),
        atLeast: z.number().int().positive(),
        distinct: z.enum(["item", "activity"]),
        version: z.string().min(1).max(128).optional(),
        ...applicable,
      })
      .strict(),
    z.object({ type: z.literal("competency"), id: Id, competency: z.enum(conceptIds), level: z.enum(LEVELS), ...applicable }).strict(),
    z
      .object({
        type: z.enum(["all", "any"]),
        id: Id,
        children: z.array(RuleSchema).min(1).max(MAX_RULE_NODES),
        reuseEvidence: z.boolean().optional(),
        ...applicable,
      })
      .strict(),
    z
      .object({
        type: z.literal("at-least"),
        id: Id,
        count: z.number().int().positive(),
        children: z.array(RuleSchema).min(1).max(MAX_RULE_NODES),
        reuseEvidence: z.boolean().optional(),
        ...applicable,
      })
      .strict(),
    z.object({ type: z.literal("unavailable"), id: Id, reason: z.string().min(1).max(1000), ...applicable }).strict(),
  ]),
);

const definition = {
  version: z.number().int().positive(),
  status: z.enum(["draft", "review", "published", "retired"]),
  title: z.string().min(1).max(200),
};

export const CompetencyDefinitionSchema: z.ZodType<CompetencyDefinition> = z
  .object({
    ...definition,
    id: z.enum(conceptIds),
    domain: Id,
    levels: z.object({ introduced: RuleSchema, assessed: RuleSchema, applied: RuleSchema, demonstrated: RuleSchema }).strict(),
  })
  .strict();

export const QualificationDefinitionSchema: z.ZodType<QualificationDefinition> = z
  .object({
    ...definition,
    id: Id,
    requirement: RuleSchema,
    draftReasons: z.array(z.string().min(1).max(1000)).max(20),
  })
  .strict();

export const StampDefinitionSchema: z.ZodType<StampDefinition> = z
  .object({
    ...definition,
    id: Id,
    territory: z.enum(TERRITORY_IDS),
    requirement: RuleSchema,
    draftReasons: z.array(z.string().min(1).max(1000)).max(20),
  })
  .strict();

export const SealDefinitionSchema: z.ZodType<SealDefinition> = z
  .object({
    ...definition,
    id: Id,
    route: Id,
    requirement: RuleSchema,
    draftReasons: z.array(z.string().min(1).max(1000)).max(20),
  })
  .strict();

/**
 * Checks size, rule depth and rule count without recursion. A rule node is
 * any object with a `type`; its depth counts from its definition's root.
 */
export function withinBounds(raw: unknown): { ok: true } | { ok: false; reason: "size" | "depth" | "nodes" | "shape" } {
  let text: string;
  try {
    text = JSON.stringify(raw) ?? "";
  } catch {
    // Cyclic or too deep for the engine to serialize.
    return { ok: false, reason: "shape" };
  }
  if (new TextEncoder().encode(text).length > MAX_DEFINITION_BYTES) return { ok: false, reason: "size" };
  let nodes = 0;
  const stack: [unknown, number][] = [[raw, 0]];
  while (stack.length > 0) {
    const [value, depth] = stack.pop()!;
    if (Array.isArray(value)) {
      for (const each of value) stack.push([each, depth]);
      continue;
    }
    if (!value || typeof value !== "object") continue;
    const isRule = "type" in value;
    const here = isRule ? depth + 1 : depth;
    if (isRule && ++nodes > MAX_RULE_NODES) return { ok: false, reason: "nodes" };
    if (here > MAX_RULE_DEPTH) return { ok: false, reason: "depth" };
    for (const child of Object.values(value)) stack.push([child, here]);
  }
  return { ok: true };
}

export type ParsedDefinition<T> = { ok: true; definition: T } | { ok: false; reason: "size" | "depth" | "nodes" | "shape" | "schema" };

function bounded<T>(schema: z.ZodType<T>, raw: unknown): ParsedDefinition<T> {
  const bounds = withinBounds(raw);
  if (!bounds.ok) return bounds;
  const parsed = schema.safeParse(raw);
  return parsed.success ? { ok: true, definition: parsed.data } : { ok: false, reason: "schema" };
}

export const parseCompetencyDefinition = (raw: unknown) => bounded(CompetencyDefinitionSchema, raw);
export const parseQualificationDefinition = (raw: unknown) => bounded(QualificationDefinitionSchema, raw);
export const parseStampDefinition = (raw: unknown) => bounded(StampDefinitionSchema, raw);
export const parseSealDefinition = (raw: unknown) => bounded(SealDefinitionSchema, raw);
