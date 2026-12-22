import type { CodingChallenge } from "../schemas/coding-challenge";
import { learningPath } from "./catalog";
import type { LearningModule } from "./module-types";

/**
 * Module content on demand (#405): each module (lesson blocks, simulation
 * steps, quiz options and answers, challenge code) is its own chunk, loaded
 * the first time a page needs it and kept for the session. The catalog
 * (./catalog) has everything else.
 */
const loaders = import.meta.glob<{ default: LearningModule }>("./modules/*.ts");
const cache = new Map<string, LearningModule>();
const pending = new Map<string, Promise<LearningModule | undefined>>();

const key = (slug: string) => `./modules/${slug}.ts`;

/** The module's content if it has already loaded, without waiting. */
export function peekModuleBody(slug: string): LearningModule | undefined {
  return cache.get(slug);
}

/** The module's content, or undefined if no module has this slug. Rejects if the chunk fails to load. */
export function loadModuleBody(slug: string): Promise<LearningModule | undefined> {
  const cached = cache.get(slug);
  if (cached) return Promise.resolve(cached);
  if (!Object.hasOwn(loaders, key(slug))) return Promise.resolve(undefined);
  let request = pending.get(slug);
  if (!request) {
    request = loaders[key(slug)]()
      .then(({ default: module }) => {
        cache.set(slug, module);
        return module;
      })
      .finally(() => pending.delete(slug));
    pending.set(slug, request);
  }
  return request;
}

const challengeOwner = new Map(
  learningPath.flatMap((module) => (module.challenge ? [[module.challenge.id, module.lesson.slug] as const] : [])),
);

/** A challenge's full definition, loaded with its module. */
export async function loadChallenge(challengeId: string): Promise<CodingChallenge | undefined> {
  const slug = challengeOwner.get(challengeId);
  return slug ? (await loadModuleBody(slug))?.challenge : undefined;
}

/** Tests only: make content available synchronously, as if every chunk had loaded. */
export function primeModuleBodies(modules: readonly LearningModule[]): void {
  for (const module of modules) cache.set(module.lesson.slug, module);
}

/** Tests only: forget every loaded module, so the next load goes through the chunk loader. */
export function clearModuleBodies(): void {
  cache.clear();
}

/** The slugs that have a module file: the catalog test checks these against the trail. */
export const moduleFileSlugs: readonly string[] = Object.keys(loaders).map((path) =>
  path.slice("./modules/".length, -".ts".length),
);
