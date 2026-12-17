/**
 * Seeded pseudo-random streams for simulations. Not cryptographic.
 *
 * Each stream is derived from the run seed plus a stable name, so adding a
 * draw to one stream (say "service") never shifts another ("arrivals").
 * Bump RANDOM_ALGORITHM if this function changes: saved runs record it.
 */
export const RANDOM_ALGORITHM = "fnv1a-mulberry32/1";

export type RandomStream = () => number;

export function randomStream(seed: number, name: string): RandomStream {
  let x = seed >>> 0;
  for (const char of name) {
    x = Math.imul(x ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Exponentially distributed whole milliseconds with the given mean (≥ 1). */
export function exponentialMs(random: RandomStream, meanMs: number): number {
  return Math.max(1, Math.round(-Math.log(1 - random()) * meanMs));
}

/**
 * One draw in [0, 1) for a named stream and a key, such as a request id.
 * Keyed draws don't depend on how many other draws happened, so a fault
 * that adds or removes requests never changes another request's luck, and
 * a baseline and a modified run stay comparable (ENGINE.md). Same algorithm
 * family as `randomStream`, recorded under RANDOM_ALGORITHM.
 */
export function keyedDraw(seed: number, name: string, key: string): number {
  return randomStream(seed, `${name}#${key}`)();
}
