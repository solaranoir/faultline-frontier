import { gzipSync } from "node:zlib";

import { expect, test, type Page } from "@playwright/test";

const DONE = "2026-12-01T12:00:00.000Z";
/** Every activity a lesson can have, done and passed: extra records for activities a lesson lacks are ignored. */
const cleared = () => ({
  lessonCompletedAt: DONE,
  simulationCompletedAt: DONE,
  quizAttempts: [{ score: 100, passed: true, completedAt: DONE }],
  challengeAttempts: [{ score: 100, passed: true, verdict: "accepted", completedAt: DONE }],
});

/**
 * 7.5 Frontier Territories release checks (#113): navigation, history,
 * deep links, keyboard and touch alternatives, reduced motion and payload.
 * Accessibility scans are in accessibility.spec.ts.
 */

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

test.describe("atlas journey (gate C)", () => {
  test("atlas → territory → destination → existing activity, and back restores each selection", async ({ page }) => {
    await page.goto("/atlas");
    if (isNarrow(page)) await expect(page.getByRole("button", { name: "Map", pressed: true })).toBeVisible();
    await page.getByRole("list", { name: "Territories" }).getByRole("link", { name: "Breaker Ridge" }).click();
    await expect(page).toHaveURL(/\/atlas\?territory=breaker-ridge$/);

    await page.getByRole("link", { name: "Enter Breaker Ridge" }).click();
    await expect(page).toHaveURL(/\/atlas\/territories\/breaker-ridge$/);
    await expect(page.getByRole("heading", { level: 1, name: "Breaker Ridge" })).toBeVisible();

    await page.getByRole("region", { name: "Missions" }).getByRole("link", { name: /Circuit Breaker Recovery/ }).click();
    await expect(page).toHaveURL(/destination=mission%3Acircuit-breaker-recovery/);
    const briefing = page.getByRole("article", { name: "Circuit Breaker Recovery briefing" });
    await briefing.getByRole("link", { name: "Open the mission" }).click();
    await expect(page).toHaveURL(/\/lessons\/circuit-breaker-recovery$/);

    await page.goBack();
    await expect(page.getByRole("article", { name: "Circuit Breaker Recovery briefing" })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/atlas\/territories\/breaker-ridge$/);
    await page.goBack();
    await expect(page.getByRole("region", { name: "Breaker Ridge summary" })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole("heading", { level: 1, name: "Breaker Ridge" })).toBeVisible();
  });

  const deepLinks: [string, RegExp][] = [
    ["/atlas/territories/atlantis", /Not on the map/],
    ["/atlas/territories/breaker-ridge?destination=lab:nowhere", /That destination isn't in Breaker Ridge/],
    ["/atlas/routes/nowhere", /Route not found/],
    ["/atlas/network?focus=concept:C-ZZ-99", /That starting point isn't in the network/],
  ];
  for (const [path, message] of deepLinks) {
    test(`an invalid deep link recovers: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByText(message).first()).toBeVisible();
      const directory = page.getByRole("main").getByRole("link", { name: /Frontier Directory/ }).first();
      await directory.click();
      await expect(page).toHaveURL(/\/atlas\/directory$/);
      await expect(page.getByText("Showing all 64 destinations")).toBeVisible();
    });
  }

  test("every map destination is in the directory, and search finds one by concept", async ({ page }) => {
    let onMaps = 0;
    for (const id of ["breaker-ridge", "signal-basin", "deadlock-canyon", "phantom-flats", "the-forge", "the-last-outpost"]) {
      await page.goto(`/atlas/territories/${id}`);
      if (isNarrow(page)) await page.getByRole("button", { name: "Map" }).click();
      const list = page.getByRole("list", { name: "Destinations" });
      await expect(list.getByRole("link").first()).toBeVisible();
      onMaps += await list.getByRole("link").count();
    }
    await page.goto("/atlas/directory");
    await expect(page.getByText(`Showing all ${onMaps} destinations`)).toBeVisible();
    await page.getByRole("searchbox", { name: "Search destinations" }).fill("idempotency");
    await expect(page.getByRole("link", { name: "Duplicate Writes: The Phantom POST" }).first()).toBeVisible();
  });

  test("progress: cleared work counts once, labs don't count, and unreadable progress shows no numbers", async ({ page, browser }) => {
    // A cleared mission with repeated passes and lab runs still counts as one mission.
    const lesson = { ...cleared(), quizAttempts: [cleared().quizAttempts[0], cleared().quizAttempts[0]] };
    await page.addInitScript((value) => localStorage.setItem("faultline-frontier:progress:v1", value), JSON.stringify({ version: 1, lessons: { "circuit-breaker-recovery": lesson } }));
    await page.goto("/atlas/territories/breaker-ridge");
    await expect(page.getByText(/^1 of 12 missions cleared$/)).toBeVisible();

    // A separate context, so the first page's saved progress can't be shared.
    const fresh = await (await browser.newContext()).newPage();
    await fresh.addInitScript(() => localStorage.setItem("faultline-frontier:progress:v1", "{broken"));
    await fresh.goto("/atlas/routes/surviving-the-cascade");
    await expect(fresh.getByText("Progress unavailable.", { exact: false }).first()).toBeVisible();
    await expect(fresh.getByText(/required missions cleared/)).toHaveCount(0);
  });
});

test.describe("map alternatives (gate E)", () => {
  test("the map works by keyboard alone: zoom, pan, and select a marker", async ({ page }) => {
    test.skip(isNarrow(page), "keyboard: desktop layouts");
    await page.goto("/atlas");
    const map = page.getByRole("group", { name: "Map of the Frontier" });
    await map.focus();
    await page.keyboard.press("+");
    await expect(page.getByText("Zoom 150%")).toBeVisible();
    const art = page.getByTestId("map-art");
    const before = await art.evaluate((el) => (el as HTMLElement).style.transform);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => art.evaluate((el) => (el as HTMLElement).style.transform)).not.toBe(before);

    // Tab reaches the markers; a focused marker is panned into view and Enter selects it.
    const marker = page.getByRole("list", { name: "Territories" }).getByRole("link", { name: "The Last Outpost" });
    for (let i = 0; i < 12 && !(await marker.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(marker).toBeFocused();
    await expect(marker).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/territory=the-last-outpost/);
    await page.keyboard.press("0");
  });

  test("touch: the switcher, 44px targets, and a one-finger drag pans once zoomed", async ({ page }) => {
    test.skip(!isNarrow(page), "touch: mobile layouts");
    await page.goto("/atlas/territories/phantom-flats");
    await expect(page.getByRole("button", { name: "List", pressed: true })).toBeVisible();
    await page.getByRole("button", { name: "Map" }).click();
    const markers = page.getByRole("list", { name: "Destinations" }).getByRole("link");
    for (const box of await markers.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole("button", { name: "Zoom in" }).click();
    const frame = page.getByRole("group", { name: "Map of Phantom Flats" });
    await frame.scrollIntoViewIfNeeded();
    const art = page.getByTestId("map-art");
    const before = await art.evaluate((el) => (el as HTMLElement).style.transform);
    const box = (await frame.boundingBox())!;
    await frame.evaluate((el, { x, y }) => {
      const fire = (type: string, cx: number, cy: number) =>
        el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, clientX: cx, clientY: cy, bubbles: true, button: 0 }));
      fire("pointerdown", x, y);
      for (let i = 1; i <= 6; i++) fire("pointermove", x - i * 15, y);
      fire("pointerup", x - 90, y);
    }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    await expect.poll(() => art.evaluate((el) => (el as HTMLElement).style.transform)).not.toBe(before);
    await expect(page).toHaveURL(/\/atlas\/territories\/phantom-flats$/);
  });

  test("territory names stay inside the overview map at narrow widths", async ({ page }) => {
    for (const width of [320, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/atlas");
      if (width < 768) await page.getByRole("button", { name: "Map", exact: true }).click();
      const frame = (await page.getByRole("group", { name: "Map of the Frontier" }).boundingBox())!;
      for (const box of await page.getByRole("list", { name: "Territories" }).getByRole("link").evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
        expect(box.left, `${width}px`).toBeGreaterThanOrEqual(frame.x - 0.5);
        expect(box.right, `${width}px`).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
      }
    }
  });

  test("reduced motion: the map changes view without animating", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/atlas");
    if (isNarrow(page)) await expect(page.getByRole("button", { name: "Map", pressed: true })).toBeVisible();
    const duration = await page.getByTestId("map-art").evaluate((el) => getComputedStyle(el).transitionDuration);
    // The global reduced-motion rule sets transitions to 0.01ms.
    expect(duration.split(",").every((d) => parseFloat(d) <= 0.001)).toBe(true);
  });
});

test.describe("payload (gate E, P5-08-11)", () => {
  test("the atlas's initial compressed payload stays under 850 KB", async ({ page }, testInfo) => {
    test.skip(isNarrow(page), "measured once, on desktop");
    const sizes = new Map<string, number>();
    page.on("response", async (response) => {
      const url = response.url();
      if (!url.startsWith(new URL(page.url() || "http://localhost").origin) && !url.includes("localhost")) return;
      try {
        sizes.set(url, gzipSync(await response.body()).length);
      } catch {
        // Redirects and aborted requests have no body.
      }
    });
    await page.goto("/atlas");
    await expect(page.getByRole("group", { name: "Map of the Frontier" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
    const atlasOnly = [...sizes].filter(([url]) => /Atlas|atlas-master|AtlasStatus|destinations/i.test(url)).reduce((sum, [, size]) => sum + size, 0);
    testInfo.annotations.push({ type: "payload", description: `whole page ${Math.round(total / 1024)} KB gzipped; atlas-specific ${Math.round(atlasOnly / 1024)} KB` });
    // Raised from 750 KB in #338: the shared bundle carries every lesson. #405
    // splits lesson content out so the kit's 750 KB can be restored.
    expect(total).toBeLessThan(850 * 1024);
  });
});

test.describe("responsive (gate E, P5-08-10)", () => {
  const paths = ["/atlas", "/atlas/territories/the-forge", "/atlas/directory", "/atlas/network?focus=concept:C-BR-01&depth=2", "/atlas/routes", "/atlas/routes/surviving-the-cascade"];
  for (const width of [375, 768, 1024, 1280]) {
    test(`no page overflow at ${width}px on any atlas page`, async ({ page }) => {
      test.skip(isNarrow(page), "widths are set explicitly; run once per theme project");
      await page.setViewportSize({ width, height: 900 });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, path).toBeLessThanOrEqual(0);
      }
    });
  }
});
