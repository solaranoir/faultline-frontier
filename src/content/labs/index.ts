import { LabSchema, type Lab } from "../../schemas/lab";
import { cacheCreekLab } from "./cache-creek";
import { expiringClaimLab } from "./expiring-claim";
import { lastItemLab } from "./last-item";
import { overloadedOutpostLab } from "./overloaded-outpost";
import { phantomPostLab } from "./phantom-post";
import { vanishingCheckpointLab } from "./vanishing-checkpoint";

/** Labs by lesson slug. A lesson without a lab keeps its guided simulation. */
export const labsByLesson: Record<string, Lab> = Object.fromEntries(
  [overloadedOutpostLab, expiringClaimLab, vanishingCheckpointLab, cacheCreekLab, lastItemLab, phantomPostLab].map((lab) => {
    const parsed = LabSchema.parse(lab);
    return [parsed.lessonSlug, parsed];
  })
);

export function getLab(slug: string): Lab | undefined {
  return Object.hasOwn(labsByLesson, slug) ? labsByLesson[slug] : undefined;
}
