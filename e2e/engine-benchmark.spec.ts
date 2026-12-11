import { writeFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { labsByLesson } from "../src/content/labs";
import { lessonUrl } from "./helpers";

/**
 * #102: engine throughput through the real Web Worker. Opt-in, because
 * timings vary by machine:
 *
 *   ENGINE_BENCH=1 npx playwright test e2e/engine-benchmark.spec.ts --project=desktop
 *
 * Each lab is skipped to its end three times, unthrottled and with the CPU
 * slowed 4× (a stand-in for a mid-range phone, not a real device). Results
 * go to ENGINE_BENCH_OUT as JSON when that is set.
 */
test.skip(
  !process.env.ENGINE_BENCH,
  "set ENGINE_BENCH=1 to run the engine benchmark",
);
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "CPU throttling needs Chromium",
);

const results: Record<string, unknown>[] = [];

for (const cpu of [1, 4]) {
  for (const lab of Object.values(labsByLesson)) {
    test(`${lab.id} at ${cpu}× CPU`, async ({ page }) => {
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setCPUThrottlingRate", { rate: cpu });
      await session.send("Performance.enable");
      await page.goto(`${lessonUrl(lab.lessonSlug)}/lab`);
      const skip = page.getByRole("button", { name: "Skip to end" });
      const finished = page.getByText(/· Finished/);

      const timings: number[] = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        await expect(skip).toBeEnabled();
        const started = Date.now();
        await skip.click();
        await expect(finished).toBeVisible({ timeout: 60_000 });
        timings.push(Date.now() - started);
        await page
          .getByRole("button", { name: "Restart with these settings" })
          .click();
        await expect(page.getByText(/0\.0 s of .* · Ready/)).toBeVisible();
      }
      await skip.click();
      await expect(finished).toBeVisible({ timeout: 60_000 });
      await page.getByText("Run record").click();
      const events = Number(
        await page.locator("dt:text('Events') + dd").textContent(),
      );
      const { metrics } = await session.send("Performance.getMetrics");
      const heap =
        metrics.find((metric) => metric.name === "JSHeapUsedSize")?.value ?? 0;

      const best = Math.min(...timings);
      results.push({
        lab: lab.id,
        cpu,
        events,
        bestMs: best,
        medianMs: [...timings].sort((a, b) => a - b)[1],
        eventsPerSecond: Math.round((events / best) * 1000),
        pageHeapMiB: Math.round((heap / 2 ** 20) * 10) / 10,
      });
    });
  }
}

test.afterAll(() => {
  console.table(results);
  if (process.env.ENGINE_BENCH_OUT)
    writeFileSync(
      process.env.ENGINE_BENCH_OUT,
      JSON.stringify(results, null, 2),
    );
});
