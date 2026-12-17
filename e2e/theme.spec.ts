import { expect, test, type Page } from "@playwright/test";

/** Theme preference (#68) and fonts (#69). */

const THEME_KEY = "faultline-frontier:theme";
const BACKGROUND = {
  "high-noon": "rgb(249, 232, 211)",
  midnight: "rgb(17, 25, 31)",
} as const;

async function saveChoice(page: Page, theme: string) {
  await page.addInitScript(
    ([key, value]) => {
      // Only seed once, so a later in-test choice survives reload.
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, value);
        sessionStorage.setItem("seeded", "1");
      }
    },
    [THEME_KEY, theme] as const
  );
}

async function expectTheme(page: Page, theme: keyof typeof BACKGROUND) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUND[theme]);
}

/** Abort the app bundle so only index.html's inline script can set the theme. */
async function withoutAppScript(page: Page) {
  await page.route(/\/assets\/index-[^/]*\.js$/, (route) => route.abort());
}

test.describe("theme preference", () => {
  test.describe("dark OS", () => {
    test.use({ colorScheme: "dark" });

    test("follows the OS with no saved choice", async ({ page }) => {
      await page.goto("/");
      await expectTheme(page, "midnight");
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
        "content",
        "#11191f"
      );
    });

    test("a saved High Noon choice applies before the app loads", async ({ page }) => {
      await saveChoice(page, "high-noon");
      await withoutAppScript(page);
      await page.goto("/");
      await expectTheme(page, "high-noon");
    });

    test("a saved choice survives reload and overrides the OS", async ({ page }) => {
      await saveChoice(page, "high-noon");
      await page.goto("/");
      await expectTheme(page, "high-noon");
      await page.reload();
      await expectTheme(page, "high-noon");
    });
  });

  test.describe("light OS", () => {
    test.use({ colorScheme: "light" });

    test("follows the OS with no saved choice", async ({ page }) => {
      await page.goto("/");
      await expectTheme(page, "high-noon");
    });

    test("a saved Midnight Watch choice applies before the app loads", async ({ page }) => {
      await saveChoice(page, "midnight");
      await withoutAppScript(page);
      await page.goto("/");
      await expectTheme(page, "midnight");
    });

    test("falls back to the OS theme without errors when storage is blocked", async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => {
        Storage.prototype.getItem = () => {
          throw new Error("storage blocked");
        };
        Storage.prototype.setItem = () => {
          throw new Error("storage blocked");
        };
      });
      await page.goto("/");
      await expectTheme(page, "high-noon");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(errors).toEqual([]);
    });
  });

  test("without JavaScript the CSS follows the OS setting", async ({ browser }) => {
    for (const [colorScheme, theme] of [
      ["dark", "midnight"],
      ["light", "high-noon"],
    ] as const) {
      const context = await browser.newContext({ javaScriptEnabled: false, colorScheme });
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.locator("body")).toHaveCSS("background-color", BACKGROUND[theme]);
      await context.close();
    }
  });
});

test.describe("brand and icons (#70)", () => {
  test("favicon and page title are installed", async ({ page }) => {
    await page.goto("/lessons/circuit-breaker-recovery");
    await expect(page).toHaveTitle("Circuit Breaker Recovery · Faultline Frontier");
    const favicon = await page.locator('link[rel="icon"]').getAttribute("href");
    const response = await page.request.get(favicon!);
    expect(response.ok()).toBe(true);
    expect(await response.text()).toContain("<svg");
  });

  test("status icons stay visible in forced-colors mode", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/lessons/circuit-breaker-recovery/challenge");
    await page.getByRole("button", { name: "Submit solution" }).click();
    const results = page.getByRole("list", { name: "Test results" });
    const icon = results.locator("svg").first();
    await expect(icon).toBeVisible();
    const stroke = await icon.evaluate((svg) => getComputedStyle(svg).stroke);
    expect(stroke).not.toBe("none");
    expect(stroke).not.toMatch(/rgba\(\d+, \d+, \d+, 0\)/);
  });
});

test.describe("fonts", () => {
  test("are self-hosted, with no font CDN requests", async ({ page }) => {
    const fontRequests: string[] = [];
    const offsite: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.resourceType() === "font") fontRequests.push(url.pathname);
      if (url.hostname !== "localhost") offsite.push(url.href);
    });

    await page.goto("/lessons/circuit-breaker-recovery");
    await page.evaluate(() => document.fonts.ready);

    const loaded = await page.evaluate(() => {
      const families: string[] = [];
      document.fonts.forEach((face) => {
        // The size-matched local fallbacks (issue 259) are not downloads.
        const family = face.family.replaceAll('"', "");
        if (face.status === "loaded" && !family.endsWith(" Fallback")) families.push(family);
      });
      return families;
    });
    expect(new Set(loaded)).toEqual(new Set(["Fraunces", "Inter", "IBM Plex Mono"]));
    expect(offsite).toEqual([]);
    expect(fontRequests.length).toBeGreaterThan(0);
    for (const path of fontRequests) expect(path).toMatch(/^\/fonts\//);
  });

  test("text still renders with the fallback stacks when the font files fail", async ({
    page,
  }) => {
    await page.route("**/fonts/**", (route) => route.abort());
    await page.goto("/");
    const heading = page.getByRole("heading", { level: 1, name: "Faultline Frontier" });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS("font-family", /Georgia/);
    const box = await heading.boundingBox();
    expect(box?.height).toBeGreaterThan(0);
  });
});
