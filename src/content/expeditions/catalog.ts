/**
 * What the catalog and lesson pages need to link to an expedition, kept out of
 * the expedition chunk so the main bundle stays small. expeditions.test.ts
 * checks every entry against the full content.
 */
export type ExpeditionLink = {
  id: string;
  /** The route segment: /expeditions/<slug>. */
  slug: string;
  title: string;
  summary: string;
  recommendedLessons: readonly string[];
};

export const expeditionLinks: readonly ExpeditionLink[] = [
  {
    id: "expedition-land-office",
    slug: "land-office",
    title: "The Land Office Rush",
    summary: "Build the service that files land claims, then keep it honest through a rush and a fire.",
    recommendedLessons: ["duplicate-writes", "last-item", "stale-marshal", "phantom-commit", "outbox-and-replay-safety"],
  },
];

export const getExpeditionPath = (link: Pick<ExpeditionLink, "slug">) => `/expeditions/${link.slug}`;

export const expeditionsForLesson = (slug: string) =>
  expeditionLinks.filter((link) => link.recommendedLessons.includes(slug));
