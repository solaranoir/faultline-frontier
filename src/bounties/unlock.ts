import { learningPath } from "../content/registry";
import type { Progress } from "../progress/progress-schema";
import type { Bounty, BountyRank } from "../schemas/bounty";

/**
 * Which lesson to finish next to open work at a rank (ADR 0003 §3).
 *
 * Bounties open as the lessons they build on are finished. When a learner
 * has nothing open at their rank, the board names the one lesson that gets
 * them closest: among the rank's bounties that need the fewest unfinished
 * lessons, the lesson that appears in the most of them, earliest on the
 * trail as the tie-break. Pure, like the scheduler.
 */

export type UnlockHint = {
  /** The lesson to finish. */
  slug: string;
  /** How many bounties at the rank finishing it opens on its own (0 if more lessons are needed). */
  opens: number;
};

const pathIndex = new Map(learningPath.map((module, index) => [module.lesson.slug, index]));

export function nextUnlock(rank: BountyRank, bounties: readonly Bounty[], progress: Progress): UnlockHint | null {
  const missingByBounty = bounties
    .filter((bounty) => bounty.active && bounty.rank === rank)
    .map((bounty) => bounty.requires.filter((slug) => !progress.lessons[slug]?.lessonCompletedAt))
    .filter((missing) => missing.length > 0);
  if (missingByBounty.length === 0) return null;

  const fewest = Math.min(...missingByBounty.map((missing) => missing.length));
  const counts = new Map<string, number>();
  for (const missing of missingByBounty) {
    if (missing.length !== fewest) continue;
    for (const slug of missing) counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }

  const order = (slug: string) => pathIndex.get(slug) ?? Number.MAX_SAFE_INTEGER;
  const [slug] = [...counts.entries()].sort(([a, countA], [b, countB]) => countB - countA || order(a) - order(b))[0];
  const opens = missingByBounty.filter((missing) => missing.length === 1 && missing[0] === slug).length;
  return { slug, opens };
}
