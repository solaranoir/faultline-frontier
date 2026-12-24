import { describe, expect, it } from "vitest";

import { heavyYear } from "./testing/heavy-year";

/**
 * ADR 0004 §8: progress stays under 1,100 KB in the worst case, 40 attempts at
 * every quiz and challenge in a year, with detail on the 10 most recent.
 */
const BUDGET_BYTES = 1100 * 1024;

describe("progress size budget", () => {
  it("stays under 1,100 KB after a worst-case year", () => {
    const bytes = new TextEncoder().encode(JSON.stringify(heavyYear())).length;
    console.log(`MEASURE progress after a heavy year: ${(bytes / 1024).toFixed(1)} KB (budget 1,100 KB)`);
    expect(bytes).toBeLessThan(BUDGET_BYTES);
  });
});
