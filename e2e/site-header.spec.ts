import { expect, test, type Locator, type Page } from "@playwright/test";

import { lessonUrl } from "./helpers";

/** Site header, primary navigation, breadcrumb and theme toggle (#73, #68). */

const THEME_KEY = "faultline-frontier:theme";
const lesson = lessonUrl("circuit-breaker-recovery");

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const primaryNav = (page: Page) => page.getByRole("navigation", { name: "Primary" });
const menuButton = (page: Page) => primaryNav(page).getByRole("button", { name: "Menu" });

async function expectFocusRing(control: Locator) {
  await expect(control).toBeFocused();
  await expect(control).toHaveCSS("outline-style", "solid");
  await expect(control).toHaveCSS("outline-width", "3px");
}

/** Tab forward until `control` has focus (at most `limit` presses). */
async function tabTo(page: Page, control: Locator, limit = 12) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    if (await control.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("control never received focus");
}

test.describe("site header", () => {
  for (const path of ["/", "/reference", lesson, `${lesson}/quiz`, `${lesson}/simulation`, `${lesson}/challenge`, "/nowhere"]) {
    test(`is on ${path} with one main and one h1`, async ({ page }) => {
      await page.goto(path);
      const banner = page.getByRole("banner");
      await expect(banner.getByRole("link", { name: "Faultline Frontier" })).toBeVisible();
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    });
  }

  test("the skip link is the first tab stop and lands on main", async ({ page }) => {
    await page.goto(lesson);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expectFocusRing(skip);
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  });

  test("marks the current page and links only existing routes", async ({ page }) => {
    await page.goto("/reference");
    if (isNarrow(page)) await menuButton(page).click();
    const links = primaryNav(page).getByRole("link");
    await expect(links).toHaveText(["Trail", "Atlas", "Passport", "Bounty Board", "Marshal's Log", "Field Reference"]);
    await expect(links.nth(5)).toHaveAttribute("aria-current", "page");
    for (const other of [0, 1, 2, 3, 4]) await expect(links.nth(other)).not.toHaveAttribute("aria-current");

    await links.nth(0).click();
    await expect(page).toHaveURL("/");
    if (isNarrow(page)) await menuButton(page).click();
    await expect(primaryNav(page).getByRole("link", { name: "Trail" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  test("is 64px tall from 768px up", async ({ page }) => {
    test.skip(isNarrow(page), "wide layouts only");
    await page.goto("/");
    await expect(menuButton(page)).toBeHidden();
    const box = await page.getByRole("banner").boundingBox();
    expect(box?.height).toBeCloseTo(65, 0); // 64px plus the 1px bottom border
  });

  test("the menu works by keyboard alone below 768px", async ({ page }) => {
    test.skip(!isNarrow(page), "narrow layouts only");
    await page.goto("/");
    const button = menuButton(page);
    const trail = primaryNav(page).getByRole("link", { name: "Trail" });
    await expect(trail).toBeHidden();

    await tabTo(page, button);
    await expectFocusRing(button);
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(trail).toBeVisible();

    await page.keyboard.press("Tab");
    await expectFocusRing(trail);
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
    await expect(trail).toBeHidden();

    // Choosing an item navigates and closes the menu (Field Reference is the sixth).
    await page.keyboard.press("Enter");
    for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/reference");
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  for (const theme of ["high-noon", "midnight"] as const) {
    test(`every header control shows focus in ${theme}`, async ({ page }) => {
      await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [THEME_KEY, theme]);
      await page.goto("/");
      const controls = [
        page.getByRole("link", { name: "Skip to main content" }),
        page.getByRole("banner").getByRole("link", { name: "Faultline Frontier" }),
        ...(isNarrow(page)
          ? [menuButton(page)]
          : [
              primaryNav(page).getByRole("link", { name: "Trail" }),
              primaryNav(page).getByRole("link", { name: "Atlas" }),
              primaryNav(page).getByRole("link", { name: "Passport" }),
              primaryNav(page).getByRole("link", { name: "Bounty Board" }),
              primaryNav(page).getByRole("link", { name: "Marshal's Log" }),
              primaryNav(page).getByRole("link", { name: "Field Reference" }),
            ]),
        page.getByRole("button", { name: "High Noon" }),
        page.getByRole("button", { name: "Midnight Watch" }),
      ];
      for (const control of controls) {
        await page.keyboard.press("Tab");
        await expectFocusRing(control);
      }
    });
  }

  test("the theme toggle works by keyboard and survives reload", async ({ page }) => {
    await page.goto("/");
    const group = page.getByRole("group", { name: "Theme" });
    const midnight = group.getByRole("button", { name: "Midnight Watch" });
    const noon = group.getByRole("button", { name: "High Noon" });

    // The default projects run with a light OS setting.
    await expect(noon).toHaveAttribute("aria-pressed", "true");
    await tabTo(page, midnight);
    await page.keyboard.press("Enter");
    await expect(midnight).toHaveAttribute("aria-pressed", "true");
    await expect(noon).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "midnight");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "midnight");
    await expect(midnight).toHaveAttribute("aria-pressed", "true");
  });

  test("the breadcrumb keeps the route and browser history", async ({ page }) => {
    await page.goto(lesson);
    await page.goto(`${lesson}/quiz`);
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText("Knowledge Check");

    await crumbs.getByRole("link", { name: "Circuit Breaker Recovery" }).click();
    await expect(page).toHaveURL(lesson);
    await page.goBack();
    await expect(page).toHaveURL(`${lesson}/quiz`);
    await page.goForward();
    await expect(page).toHaveURL(lesson);

    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Trail" }).click();
    await expect(page).toHaveURL("/");
  });
});
