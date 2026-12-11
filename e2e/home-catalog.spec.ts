import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { learningPath } from "../src/content/registry";

/** Trail search and filters (#77): search plus filter plus reset, URL state, and the empty state. */
const total = learningPath.length;
const python = learningPath.filter((module) => module.lesson.category === "python");

test("search, category and reset narrow and restore the trail, through the URL", async ({ page }) => {
  await page.goto("/");
  const status = page.getByRole("status").filter({ hasText: /^Showing/ });
  await expect(status).toHaveText(`Showing all ${total} lessons`);

  await page.getByLabel("Category").selectOption("python");
  await expect(status).toHaveText(`Showing ${python.length} of ${total} lessons`);
  await expect(page).toHaveURL(/\?category=python$/);

  const word = python[0].lesson.title.split(/\W+/)[0];
  await page.getByLabel("Search lessons").fill(word.toUpperCase());
  await expect(page.getByRole("link", { name: python[0].lesson.title, exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`q=${word.toUpperCase()}`));

  await page.reload();
  await expect(page.getByLabel("Category")).toHaveValue("python");
  await expect(page.getByLabel("Search lessons")).toHaveValue(word.toUpperCase());

  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(status).toHaveText(`Showing all ${total} lessons`);
  await expect(page).toHaveURL(/\/$/);
});

test("no matches shows a distinct empty state that brings every lesson back", async ({ page }) => {
  await page.goto("/?q=zzz-no-such-lesson");
  await expect(page.getByText("No lessons match these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Show every lesson" }).click();
  await expect(page.getByRole("article")).toHaveCount(total);
  await expect(page.getByLabel("Search lessons")).toBeFocused();
});

test("filters work from the keyboard alone", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Search lessons").focus();
  await page.keyboard.type("zzz-no-such-lesson");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Category")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Reset filters" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(total);
});

for (const theme of ["high-noon", "midnight"] as const) {
  test(`filtered and empty trail states pass axe (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("faultline-frontier:theme", value), theme);
    for (const url of ["/?category=python&status=not-started", "/?q=zzz-no-such-lesson"]) {
      await page.goto(url);
      await expect(page.getByRole("search", { name: "Filter the trail" })).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations, url).toEqual([]);
    }
  });
}
