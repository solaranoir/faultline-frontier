import type { Recommendation, TrailGuideRule } from "../../atlas/trail-guide";
import type { AtlasRoute } from "../../content/atlas/schemas";

/** The Trail Guide's words (7.5, issue 112), shared with the passport's Next Expedition (issue 120). */

export const RULE_NAMES: Record<TrailGuideRule, string> = {
  "continue-route": "Next on this route",
  "resume-mission": "Pick up where you left off",
  "related-lab": "Try a lab",
  "related-mission": "A connected mission",
  "review-foundation": "A foundation",
  "start-here": "Start here",
};

export function trailGuideReason(recommendation: Recommendation, route: AtlasRoute | undefined, title: (id: string) => string): string {
  const because = recommendation.because[0];
  switch (recommendation.rule) {
    case "continue-route":
      return `It's the first required mission on ${route?.title ?? "this route"} you haven't cleared yet.`;
    case "resume-mission":
      return "You've started this mission and haven't cleared it yet.";
    case "related-lab":
      return `It's the lab beside ${title(because)}, and you haven't run it yet.`;
    case "related-mission":
      return `The Engineering Network connects it to ${title(because)}, and you haven't started it yet.`;
    case "review-foundation":
      return `It's recommended before ${title(because)}, and you haven't cleared it yet.`;
    case "start-here":
      return route ? `It's where ${route.title} begins.` : "It's where the trail begins.";
  }
}
