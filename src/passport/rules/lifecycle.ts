import { stableJson } from "../../sync/records";
import type { CompetencyDefinition, DefinitionStatus, QualificationDefinition, SealDefinition, StampDefinition } from "../definitions/types";

/**
 * The publication lifecycle (7.6, issue 118; P6-05-09; DESIGN-FREEZE 20):
 * draft → review → published → retired. A published version never changes:
 * a change is a new version, with a new digest, and only published versions
 * award. A retired version stays inspectable and keeps its awards.
 */

export type Definition = CompetencyDefinition | QualificationDefinition | StampDefinition | SealDefinition;

const NEXT: Readonly<Record<DefinitionStatus, readonly DefinitionStatus[]>> = {
  draft: ["review"],
  // A reviewer can send a draft back.
  review: ["draft", "published"],
  published: ["retired"],
  retired: [],
};

export const canTransition = (from: DefinitionStatus, to: DefinitionStatus) => NEXT[from].includes(to);

/** Moves a definition along the lifecycle; any other move throws. */
export function transition<T extends Definition>(definition: T, to: DefinitionStatus): T {
  if (!canTransition(definition.status, to)) throw new Error(`${definition.id}@${definition.version} can't go from ${definition.status} to ${to}`);
  return { ...definition, status: to };
}

/**
 * The version that is current for each id: the published one if there is
 * one, otherwise the newest version not retired, otherwise the newest.
 * Retired versions stay inspectable through the full list.
 */
export function currentDefinitions<T extends Definition>(definitions: readonly T[]): T[] {
  const byId = new Map<string, T[]>();
  for (const definition of definitions) byId.set(definition.id, [...(byId.get(definition.id) ?? []), definition]);
  return [...byId.values()].map((versions) => {
    const newest = [...versions].sort((a, b) => b.version - a.version);
    return newest.find((each) => each.status === "published") ?? newest.find((each) => each.status !== "retired") ?? newest[0];
  });
}

/** Lifecycle fields: they change with the definition's status, not its meaning (decision issue 365, item 6). */
const LIFECYCLE_FIELDS = new Set(["status", "reviewedAt", "reviewedBy", "publishedAt", "draftReasons"]);

/** The canonical JSON a digest covers: sorted keys, no whitespace, lifecycle fields left out. */
export function canonicalDefinition(definition: Definition): string {
  return stableJson(Object.fromEntries(Object.entries(definition).filter(([key]) => !LIFECYCLE_FIELDS.has(key))));
}

/** SHA-256 over the canonical JSON, UTF-8, as 64 hex digits (decision issue 365, item 6). */
export async function definitionDigest(definition: Definition): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalDefinition(definition))));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
