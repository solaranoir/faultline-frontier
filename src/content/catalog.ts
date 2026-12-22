import catalogData from "./catalog.json" with { type: "json" };
import { trailHelpers, type CatalogModule } from "./module-types";

/**
 * The learning trail without lesson content (#405): what the shared bundle
 * carries. A module's content (lesson blocks, simulation steps, quiz options
 * and answers, challenge code) loads on demand through ./bodies.
 *
 * catalog.json is generated from the full registry. After changing any
 * lesson, simulation, quiz or challenge, regenerate it:
 *
 *   UPDATE_CONTENT_CATALOG=1 npx vitest run src/content/catalog.test.ts
 *
 * catalog.test.ts fails if it has drifted.
 */
export const learningPath: readonly CatalogModule[] = catalogData as unknown as readonly CatalogModule[];

export { getLessonPath, getModuleActivities, type CatalogModule } from "./module-types";

export const { learningModules, getLearningModule, getNextModule, getPreviousModule, getChallenge } =
  trailHelpers(learningPath);
