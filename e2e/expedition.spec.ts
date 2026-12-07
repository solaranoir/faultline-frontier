import { expect, test, type Page } from "@playwright/test";

import { editor, expectNoAxeViolations, expectNoHorizontalScroll, lessonUrl, replaceCode } from "./helpers";

// Frontier Expeditions (ADR 0005, #177), against the simulated grader.
const url = "/expeditions/land-office";

async function open(page: Page) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1, name: "The Land Office Rush" })).toBeVisible();
  await editor(page);
}

const verify = (page: Page, stage: number) => page.getByRole("button", { name: `Verify stage ${stage}` }).click();

test.describe("Frontier Expedition workspace", () => {
  test("opens from the trail and from a lesson it builds on", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "The Land Office Rush" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "The Land Office Rush" })).toBeVisible();

    await page.goto(lessonUrl("phantom-commit"));
    await page.getByRole("link", { name: /Put this lesson to work: The Land Office Rush/ }).click();
    await expect(page).toHaveURL(url);
  });

  test("an untouched workspace fails; edited code passes and opens the walkthrough", async ({ page }) => {
    await open(page);
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: "Not yet: some tests failed" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Stage 1 test results" })).toContainText("A hidden test");

    await replaceCode(page, "from pydantic import BaseModel\n\nclass Filing(BaseModel):\n    prospector: str\n");
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: /Stage 1 passed/ })).toBeVisible();
    const stages = page.getByRole("navigation", { name: "Stages" });
    await expect(stages.getByRole("button", { name: /Stage 1: Open the office/ })).toContainText("Passed");
    await page.getByText("How the reference solves stage 1").click();
    await expect(page.getByText(/The reference keeps two models/)).toBeVisible();
  });

  test("drafts survive a reload and a new tab, and carry into the next stage", async ({ page, context }) => {
    await open(page);
    await replaceCode(page, "# my models\n");
    await expect(await editor(page)).toContainText("# my models");
    await page.reload();
    await expect(await editor(page)).toContainText("# my models");

    const second = await context.newPage();
    await open(second);
    await expect(await editor(second)).toContainText("# my models");

    await second.getByRole("button", { name: /Stage 2: Keep the ledger/ }).click();
    await expect(second.getByRole("tab", { name: "app/store.py" })).toHaveAttribute("aria-selected", "true");
    await second.getByRole("tab", { name: "app/models.py" }).click();
    await expect(await editor(second)).toContainText("# my models");
  });

  test("read-only files are locked; files switch from the keyboard", async ({ page }) => {
    await open(page);
    const models = page.getByRole("tab", { name: "app/models.py" });
    await models.focus();
    await page.keyboard.press("ArrowLeft");
    const init = page.getByRole("tab", { name: "app/__init__.py (read-only)" });
    await expect(init).toBeFocused();
    await expect(init).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Read-only: supplied by the expedition.", { exact: false })).toBeVisible();

    const root = await editor(page);
    await root.locator(".view-lines").click();
    await page.keyboard.insertText("tampered = True\n");
    await expect(root).not.toContainText("tampered");
  });

  test("hints are revealed one at a time", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Show a hint (1 of 3)" }).click();
    await expect(page.getByRole("button", { name: "Show the next hint (2 of 3)" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Show the next hint (2 of 3)" })).toBeVisible();
  });

  test("passes axe with results, hints and a read-only file showing", async ({ page }) => {
    await open(page);
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Show a hint (1 of 3)" }).click();
    await page.getByRole("tab", { name: "app/__init__.py (read-only)" }).click();
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: "Not yet: some tests failed" })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("every control outside the editor is at least 44 px", async ({ page }) => {
    await open(page);
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: "Not yet: some tests failed" })).toBeVisible();
    const small = await page
      .locator("main")
      .locator("a, button, summary")
      .evaluateAll((elements) =>
        elements
          .filter((element) => !element.closest(".monaco-editor"))
          .map((element) => {
            const box = element.getBoundingClientRect();
            return { text: (element.textContent ?? "").trim().slice(0, 40), width: box.width, height: box.height };
          })
          .filter((box) => box.width > 0 && (box.width < 44 || box.height < 44))
      );
    expect(small).toEqual([]);
  });
});

test.describe("Frontier Expedition at 320px", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("reflows, with the editor scrolling inside its own region", async ({ page }) => {
    await open(page);
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: "Not yet: some tests failed" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page);
  });
});

test.describe("Expedition results in progress (#180)", () => {
  test("a passed stage shows on the trail and in the Marshal's Log after a reload", async ({ page }) => {
    await open(page);
    await replaceCode(page, "from pydantic import BaseModel\n\nclass Filing(BaseModel):\n    prospector: str\n");
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: /Stage 1 passed/ })).toBeVisible();

    await page.goto("/");
    await page.reload();
    const expeditions = page.getByRole("region", { name: "Frontier Expeditions" });
    await expect(expeditions).toContainText("1 of 4 stages passed");
    await expectNoAxeViolations(page);

    await page.goto("/log");
    const attempts = page.getByRole("region", { name: "Attempts", exact: true });
    await expect(attempts).toContainText("Expedition · The Land Office Rush");
    await expect(attempts).toContainText("Stage 1 passed");
    await expectNoAxeViolations(page);
  });
});
