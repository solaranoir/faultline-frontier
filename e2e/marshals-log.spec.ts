import { expect, test, type Page } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import { PROGRESS_STORAGE_KEY } from "../src/progress/progress-storage";
import { answerQuizCorrectly, expectNoAxeViolations, expectNoHorizontalScroll, lessonUrl } from "./helpers";

/** The Marshal's Log (#171): attempts, mistakes, mastery and practice survive sessions. */

const module = learningPath.find((m) => m.lesson.slug === "stale-marshal")!;
const [first] = module.quiz!.questions;
if (first.type !== "single-choice") throw new Error("stale-marshal's first question is single choice");
const wrong = first.options.find((option) => option.id !== first.correctAnswer)!;

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function takeQuiz(page: Page, missFirst: boolean) {
  await page.goto(`${lessonUrl("stale-marshal")}/quiz`);
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{"lessons":{}}'), PROGRESS_STORAGE_KEY);
  const count = before.lessons["stale-marshal"]?.quizAttempts.length ?? 0;
  await answerQuizCorrectly(page, module);
  if (missFirst) {
    await page.getByRole("group", { name: `1. ${first.prompt}` }).getByLabel(wrong.text, { exact: true }).check();
  }
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect
    .poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).lessons["stale-marshal"]?.quizAttempts.length ?? 0, PROGRESS_STORAGE_KEY))
    .toBe(count + 1);
}

test("a missed question becomes a mistake and the first practice, survives a reload, and is put right", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const menu = nav.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  await nav.getByRole("link", { name: "Marshal's Log" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Marshal's Log" })).toBeVisible();
  await expect(region(page, "Attempts")).toContainText("Nothing logged yet.");

  await takeQuiz(page, true);
  await page.goto("/log");
  await page.reload();

  const practice = region(page, "Recommended practice");
  await expect(practice.getByRole("listitem").first()).toContainText("haven't got it right since");
  await expect(region(page, "Mistakes to practise")).toContainText(first.prompt.slice(0, 40));
  // One miss in six still passes the quiz; the miss is logged all the same.
  await expect(region(page, "Attempts")).toContainText(/Passed, \d+%/);
  await expect(region(page, "Attempts").getByRole("status")).toHaveText("1 attempt");

  // Put it right through the log's own link.
  await region(page, "Mistakes to practise").getByRole("link", { name: /^Practise this:/ }).click();
  await expect(page).toHaveURL(/\/lessons\/stale-marshal\/quiz$/);
  await takeQuiz(page, false);
  await page.goto("/log");
  await expect(region(page, "Mistakes to practise")).toContainText("Everything you've missed so far has been put right.");
  await region(page, "Mistakes to practise").getByText("Put right (1)").click();
  await expect(region(page, "Mistakes to practise")).toContainText("put right");
});

test("the lesson panel is now called Mission Manifest", async ({ page }) => {
  await page.goto(lessonUrl("stale-marshal"));
  await expect(page.getByRole("region", { name: "Lesson progress" }).getByRole("heading", { name: "Mission Manifest" })).toBeVisible();
});

test.describe("accessibility and reflow", () => {
  for (const state of ["empty", "with mistakes"] as const) {
    test(`no axe violations, no sideways scroll at 320 px, 44 px targets: ${state}`, async ({ page }) => {
      if (state === "with mistakes") await takeQuiz(page, true);
      await page.goto("/log");
      await expect(page.getByRole("heading", { level: 1, name: "Marshal's Log" })).toBeVisible();
      await expectNoAxeViolations(page);

      const small = await page.locator("main").locator("a, button, summary, select").evaluateAll((elements) =>
        elements
          .map((element) => {
            const box = element.getBoundingClientRect();
            return { text: (element.textContent ?? "").trim().slice(0, 40), width: box.width, height: box.height };
          })
          .filter((box) => box.width > 0 && (box.width < 44 || box.height < 44))
      );
      expect(small).toEqual([]);

      await page.setViewportSize({ width: 320, height: 800 });
      await expectNoHorizontalScroll(page);
    });
  }

  test("keyboard: the filters and delete confirmation work without a mouse", async ({ page }) => {
    await takeQuiz(page, true);
    await page.goto("/log");
    const challenges = region(page, "Attempts").getByRole("button", { name: "Challenges" });
    await challenges.focus();
    await page.keyboard.press("Enter");
    await expect(challenges).toHaveAttribute("aria-pressed", "true");
    await expect(region(page, "Attempts").getByRole("status")).toHaveText("0 attempts");

    const trigger = page.getByRole("button", { name: "Delete my progress…" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Delete all progress in this browser?" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(trigger).toBeFocused();
  });
});
