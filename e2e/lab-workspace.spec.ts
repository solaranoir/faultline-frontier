import { expect, test } from "@playwright/test";

import { lessonUrl, seedTheme, THEMES } from "./helpers";

/**
 * The 7.4 lab workspace layout (ticket 87, WORKSPACE.md): no page overflow at
 * 320, 768, 1024, 1280 and 1440px in both themes; the controls rail beside
 * the main area from 1024px; stacked below; section links under 768px; and
 * the run's clock and controls in reach after scrolling.
 */
const WIDTHS = [320, 768, 1024, 1280, 1440] as const;
const labUrl = `${lessonUrl("overloaded-outpost")}/lab`;

test.describe("lab workspace layout", () => {
  test.skip(({ isMobile }) => isMobile, "Sets its own viewport");

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      test(`${theme} at ${width}px`, async ({ page }) => {
        await seedTheme(page, theme);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(labUrl);
        await expect(page.getByText(/0\.0 s of 40\.0 s · Ready/)).toBeVisible();

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);

        const topology = await page.getByRole("heading", { name: "Topology" }).boundingBox();
        const controls = await page.getByRole("heading", { name: "Controls" }).boundingBox();
        if (width >= 1024) {
          expect(controls!.x).toBeGreaterThan(topology!.x + topology!.width);
        } else {
          expect(controls!.y).toBeGreaterThan(topology!.y);
        }

        const sectionLinks = page.getByRole("navigation", { name: "Lab sections" });
        if (width < 768) await expect(sectionLinks).toBeVisible();
        else await expect(sectionLinks).toBeHidden();

        // Scrolled to the controls, the clock and run buttons are still on screen.
        await page.getByRole("heading", { name: "Controls" }).scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 600);
        await expect(page.getByRole("button", { name: "Skip to end" })).toBeInViewport();
      });
    }
  }

  test("section links reach every section on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(labUrl);
    await expect(page.getByText(/0\.0 s of 40\.0 s · Ready/)).toBeVisible();
    const links = page.getByRole("navigation", { name: "Lab sections" }).getByRole("link");
    for (const name of ["Topology", "Readings", "Controls", "Goals"]) {
      await links.filter({ hasText: name }).click();
      await expect(page.getByRole("heading", { name, exact: true })).toBeInViewport();
    }
  });
});
