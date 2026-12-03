import { expect, test } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import {
  answerQuizCorrectly,
  completeSimulation,
  lessonUrl,
} from "./helpers";

/**
 * Sprint definition of done: a learner can complete any lesson, run its
 * simulation, answer its quiz, refresh the page and retain completion state.
 */
for (const module of learningPath) {
  const { lesson } = module;

  test(`learner completes "${lesson.title}" and keeps progress after reload`, async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("link", { name: lesson.title, exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: lesson.title })
    ).toBeVisible();

    await page.getByRole("button", { name: "Mark lesson complete" }).click();
    await expect(
      page.getByRole("button", { name: "Lesson completed" })
    ).toBeDisabled();

    await page
      .getByRole("link", { name: "Start activity: The Failure Range" })
      .click();
    await completeSimulation(page, module);

    await page.getByRole("link", { name: "Continue to Knowledge Check" }).click();
    await answerQuizCorrectly(page, module);
    await page.getByRole("button", { name: "Submit answers" }).click();
    await expect(page.getByText("Passed. Well done, explorer.")).toBeVisible();

    await page.goto(lessonUrl(lesson.slug));
    await page.reload();

    const log = page.getByRole("region", { name: "Lesson progress" });
    await expect(log.getByText("100%", { exact: true })).toBeVisible();
    await expect(log.getByText("Best quiz score: 100%")).toBeVisible();

    await page.goto("/");
    await page.reload();
    await expect(page.getByText(/^1 of \d+ lessons fully cleared$/)).toBeVisible();
  });
}

test("unknown routes show the not-found page with a way home", async ({ page }) => {
  await page.goto("/lessons/does-not-exist");
  await expect(
    page.getByRole("heading", { name: "Lost beyond the frontier" })
  ).toBeVisible();

  await page.getByRole("link", { name: "Return to the learning trail" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Faultline Frontier" })
  ).toBeVisible();
});

test("corrupted saved progress does not break the app", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem("faultline-frontier:progress:v1", "{not json")
  );
  await page.reload();

  await expect(page.getByText(/^0 of \d+ lessons fully cleared$/)).toBeVisible();
});
