import { expect, test, type Page } from "@playwright/test";

import { learningPath } from "../../src/content/registry";
import { PROGRESS_STORAGE_KEY } from "../../src/progress/progress-storage";
import { answerQuizCorrectly, lessonUrl } from "../helpers";

/**
 * Sync against the real learner log (#172), in the stack job's containers:
 * the web image's runtime config, the log service, PostgreSQL and CORS
 * together. e2e/sync.spec.ts covers the behaviour in depth against a fake.
 * Run with `npx playwright test -c playwright.stack.config.ts` once
 * `docker compose up` is running.
 */

const module = learningPath.find((m) => m.lesson.slug === "stale-marshal")!;
const panel = (page: Page) => page.getByRole("region", { name: "Sync across devices" });
const attempts = (page: Page) => page.getByRole("region", { name: "Attempts", exact: true });

const savedQuizzes = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? '{"lessons":{}}').lessons["stale-marshal"]?.quizAttempts.length ?? 0,
    PROGRESS_STORAGE_KEY
  );

async function takeQuiz(page: Page) {
  await page.goto(`${lessonUrl("stale-marshal")}/quiz`);
  const before = await savedQuizzes(page);
  await answerQuizCorrectly(page, module);
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect.poll(() => savedQuizzes(page)).toBe(before + 1);
}

test("history syncs between two devices through the real log, and can be deleted", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await a.goto("/log");
  await panel(a).getByRole("button", { name: "Turn on sync" }).click();
  const code = (await panel(a).getByLabel(/^Recovery code:/).textContent())!;
  await panel(a).getByLabel(/type the last group/).fill(code.split("-").at(-1)!);
  await panel(a).getByRole("button", { name: "I've saved it: turn on sync" }).click();
  await expect(panel(a).getByRole("status")).toHaveText("Synced just now.");

  await takeQuiz(a);
  await a.goto("/log");
  await panel(a).getByRole("button", { name: "Sync now" }).click();
  await expect(panel(a).getByRole("status")).toHaveText("Synced just now.");

  // A second device restores from the code and gets the attempt, with its detail.
  const b = await (await browser.newContext()).newPage();
  await b.goto("/log");
  await panel(b).getByRole("button", { name: "Use a code from another device" }).click();
  await panel(b).getByLabel("Recovery code").fill(code);
  await panel(b).getByRole("button", { name: "Restore my history" }).click();
  await expect(panel(b).getByRole("status")).toHaveText("Synced just now.");
  await expect(attempts(b).getByRole("status")).toHaveText("1 attempt");
  await expect(attempts(b)).toContainText("Quiz · The Stale Marshal");
  const synced = await b.evaluate((key) => JSON.parse(localStorage.getItem(key)!).lessons["stale-marshal"].quizAttempts[0], PROGRESS_STORAGE_KEY);
  expect(Object.keys(synced.answers)).toHaveLength(module.quiz!.questions.length);

  // Deleting from one device removes the server's copy; the other is told plainly.
  await panel(a).getByRole("button", { name: "Delete my synced data…" }).click();
  await panel(a).getByRole("button", { name: "Delete synced data" }).click();
  await expect(panel(a).getByRole("button", { name: "Turn on sync" })).toBeVisible();
  await expect(attempts(a).getByRole("status")).toHaveText("1 attempt");

  await panel(b).getByRole("button", { name: "Sync now" }).click();
  await expect(panel(b).getByRole("status")).toContainText("no longer recognises this device's code");
});
