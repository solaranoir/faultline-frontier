import { destinationsById } from "../../atlas/destinations";
import { labNodeId, missionNodeId } from "../../content/atlas/graph";
import { expeditionLinks, getExpeditionPath } from "../../content/expeditions/catalog";
import { labsByLesson } from "../../content/labs";
import { learningPath } from "../../content/registry";
import type { Activity, ResolveDestination } from "./recommend";

/**
 * The shipped destinations the recommendations can point to (issue 120):
 * Atlas missions and labs, and expeditions. An activity a lesson doesn't
 * offer (a quiz it has no quiz for, a lab it has no lab for) resolves to
 * nothing, so it produces no evidence and is never suggested.
 */

export const expeditionId = (slug: string) => `expedition:${slug}`;

const modules = new Map(learningPath.map((module) => [module.lesson.slug, module]));
const expeditions = new Map(expeditionLinks.map((link) => [expeditionId(link.slug), link]));

const offers: Readonly<Record<Exclude<Activity, "expedition" | "lab">, (slug: string) => boolean>> = {
  lesson: () => true,
  quiz: (slug) => Boolean(modules.get(slug)?.quiz),
  challenge: (slug) => Boolean(modules.get(slug)?.challenge),
};

export const resolveDestination: ResolveDestination = (slug, activity) => {
  if (activity === "expedition") return expeditions.has(expeditionId(slug)) ? expeditionId(slug) : undefined;
  if (activity === "lab") {
    const lab = Object.hasOwn(labsByLesson, slug) ? labsByLesson[slug] : undefined;
    return lab && destinationsById.has(labNodeId(lab.id)) ? labNodeId(lab.id) : undefined;
  }
  return modules.has(slug) && offers[activity](slug) && destinationsById.has(missionNodeId(slug)) ? missionNodeId(slug) : undefined;
};

/** A destination's title and where it opens. */
export type DestinationLink = { title: string; href: string; kind: "mission" | "lab" | "expedition"; nodeId?: string };

export function destinationLink(destinationId: string): DestinationLink | undefined {
  const expedition = expeditions.get(destinationId);
  if (expedition) return { title: expedition.title, href: getExpeditionPath(expedition), kind: "expedition" };
  const destination = destinationsById.get(destinationId);
  return destination && { title: destination.title, href: destination.href, kind: destination.kind, nodeId: destination.nodeId };
}
