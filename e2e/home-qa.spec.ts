import { expect, test, type Page } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import { partialProgress, seedProgress, waitForStableRender } from "./helpers";

/**
 * 7.2 QA (#95): matrix rows that no other spec covers. Layout shift, broken
 * images, the catalog's column count, and lazy loading. Desktop projects only:
 * these are layout measurements at fixed widths.
 */
test.skip(({ isMobile }) => isMobile, "layout checks run at fixed desktop widths");

/** Cumulative layout shift from load until the page settles, scrolling once to the bottom. */
async function measureLayoutShift(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(async () => {
    // Let the web-font swap render before scrolling, as it does for a visitor
    // who loads at the top: the swap re-wraps some card titles below the fold
    // (a known, separately filed font-metrics issue) and would otherwise be
    // counted only because the test scrolled in the same frame.
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 800));
  });
  return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
}

test.describe("layout shift", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("first visit: no meaningful layout shift (CLS below 0.05)", async ({ page }) => {
    expect(await measureLayoutShift(page)).toBeLessThan(0.05);
  });

  test("returning learner: no meaningful layout shift (CLS below 0.05)", async ({ page }) => {
    await seedProgress(page, partialProgress(learningPath[0].lesson.slug, learningPath[1].lesson.slug));
    expect(await measureLayoutShift(page)).toBeLessThan(0.05);
  });
});

test.describe("missing images", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("with every WebP blocked, every card still shows its title and a working fallback", async ({ page }) => {
    await page.route(/\.webp(\?|$)/, (route) => route.abort());
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await waitForStableRender(page);
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(learningPath.length);
    // Each card ends on a fallback that loaded (family or category SVG) or the neutral mark: never a broken image.
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll("article")).filter((card) => {
            const image = card.querySelector("img");
            if (card.querySelector('[data-artwork="mark"]')) return false;
            return !image || !image.complete || image.naturalWidth === 0;
          }).length
        )
      )
      .toBe(0);
    for (const { lesson } of learningPath.slice(0, 3)) {
      await expect(page.getByRole("link", { name: lesson.title, exact: true })).toBeVisible();
    }
  });

  test("with the hero image blocked, the hero keeps its box and its text", async ({ page }) => {
    await page.route(/expedition-.*\.webp(\?|$)/, (route) => route.abort());
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Faultline Frontier" })).toBeVisible();
    const box = await page.locator('[data-variant] img').boundingBox();
    expect(box!.height).toBeGreaterThan(150);
  });
});

test.describe("catalog columns", () => {
  const firstTwoTops = async (page: Page) => {
    const cards = page.getByRole("article");
    const [a, b] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
    return { a: a!, b: b! };
  };

  test("two columns on desktop (1440px)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const { a, b } = await firstTwoTops(page);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);
  });

  test("card art fills the card's height, cropped rather than letterboxed (decided in issue 260)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const card = page.getByRole("article").first();
    const contentHeight = await card.evaluate((element) => {
      const style = getComputedStyle(element);
      return element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    });
    const artBox = await card.locator("img").boundingBox();
    expect(Math.abs(artBox!.height - contentHeight)).toBeLessThan(1);
    await expect(card.locator("img")).toHaveCSS("object-fit", "cover");
  });

  for (const width of [768, 375]) {
    test(`one column at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const { a, b } = await firstTwoTops(page);
      expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
    });
  }
});

test.describe("image loading", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the hero loads eagerly at high priority; card art is lazy and deferred", async ({ page }) => {
    const requested = new Set<string>();
    page.on("request", (request) => {
      if (/\/lessons\/.*\.webp|-[0-9a-zA-Z_-]+\.webp/.test(request.url()) && !/expedition/.test(request.url())) {
        requested.add(request.url());
      }
    });
    await page.goto("/");
    const hero = page.locator("[data-variant] img");
    await expect(hero).toHaveAttribute("fetchpriority", "high");
    expect(await hero.getAttribute("loading")).not.toBe("lazy");
    const lazy = await page.locator("article img").evaluateAll((images) =>
      images.filter((image) => (image as HTMLImageElement).loading === "lazy").length
    );
    expect(lazy).toBe(await page.locator("article img").count());
    await page.waitForLoadState("networkidle");
    // Without scrolling, the browser fetches only the art near the viewport.
    expect(requested.size).toBeGreaterThan(0);
    expect(requested.size).toBeLessThan(learningPath.length);
  });
});
