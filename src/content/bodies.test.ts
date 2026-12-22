import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { clearModuleBodies, loadChallenge, loadModuleBody, moduleFileSlugs, peekModuleBody, primeModuleBodies } from "./bodies";
import { learningPath as catalogPath } from "./catalog";
import { learningPath as fullPath } from "./registry";

/** Module content loads on demand (issue 405); the test setup primes it, so clear it here. */
describe("module bodies", () => {
  beforeEach(() => clearModuleBodies());
  afterAll(() => primeModuleBodies(fullPath));

  it("have exactly one module file per module on the trail", () => {
    expect([...moduleFileSlugs].sort()).toEqual(catalogPath.map((module) => module.lesson.slug).sort());
  });

  it("load each module's full content, the same as the registry's", async () => {
    for (const module of fullPath) {
      expect(peekModuleBody(module.lesson.slug)).toBeUndefined();
      expect(await loadModuleBody(module.lesson.slug), module.lesson.slug).toBe(module);
      expect(peekModuleBody(module.lesson.slug)).toBe(module);
    }
  });

  it("load each module once, however many pages ask at the same time", async () => {
    const [first, second] = await Promise.all([loadModuleBody("duplicate-writes"), loadModuleBody("duplicate-writes")]);
    expect(first).toBe(second);
  });

  it("resolve an unknown slug to undefined", async () => {
    expect(await loadModuleBody("no-such-lesson")).toBeUndefined();
    expect(await loadModuleBody("__proto__")).toBeUndefined();
  });

  it("load a challenge's full definition by its id", async () => {
    const owner = fullPath.find((module) => module.challenge)!;
    expect(await loadChallenge(owner.challenge!.id)).toBe(owner.challenge);
    expect(await loadChallenge("challenge-nope")).toBeUndefined();
  });
});
