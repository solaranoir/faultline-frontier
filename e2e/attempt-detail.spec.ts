import { expect, test, type Page } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import { PROGRESS_STORAGE_KEY } from "../src/progress/progress-storage";
import type { Progress } from "../src/progress/progress-schema";
import { answerQuizCorrectly, lessonUrl, replaceCode } from "./helpers";

/** ADR 0004 §4 (#165): per-question and per-test detail is saved and survives a reload. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function savedProgress(page: Page): Promise<Progress> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), PROGRESS_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as Progress) : { version: 1, lessons: {} };
}

test("a quiz attempt records each answer, including the one that was wrong", async ({ page }) => {
  const module = learningPath.find((m) => m.quiz?.questions[0].type === "single-choice")!;
  const [first] = module.quiz!.questions;
  if (first.type !== "single-choice") throw new Error("unreachable");
  const wrong = first.options.find((option) => option.id !== first.correctAnswer)!;
  const slug = module.lesson.slug;

  await page.goto(`${lessonUrl(slug)}/quiz`);
  await answerQuizCorrectly(page, module);
  await page.getByRole("group", { name: `1. ${first.prompt}` }).getByLabel(wrong.text, { exact: true }).check();
  await page.getByRole("button", { name: "Submit answers" }).click();

  await expect.poll(async () => (await savedProgress(page)).lessons[slug]?.quizAttempts.length ?? 0).toBe(1);
  await page.reload();

  const [attempt] = (await savedProgress(page)).lessons[slug].quizAttempts;
  expect(attempt.id).toMatch(UUID);
  expect(attempt.answers![first.id]).toEqual({ chosen: [wrong.id], correct: false });
  for (const question of module.quiz!.questions.slice(1)) {
    expect(attempt.answers![question.id].correct, question.id).toBe(true);
  }
});

test("a challenge attempt records each test's outcome and never the code", async ({ page }) => {
  const module = learningPath.find((m) => m.challenge && !m.challenge.optional)!;
  const slug = module.lesson.slug;
  const code = "# a distinctive solution marker 7f3a\n";

  await page.goto(`${lessonUrl(slug)}/challenge`);
  await replaceCode(page, code);
  await page.getByRole("button", { name: "Submit solution" }).click();

  await expect.poll(async () => (await savedProgress(page)).lessons[slug]?.challengeAttempts.length ?? 0).toBe(1);
  await page.reload();

  const raw = await page.evaluate((key) => localStorage.getItem(key)!, PROGRESS_STORAGE_KEY);
  expect(raw).not.toContain("7f3a");
  const [attempt] = (JSON.parse(raw) as Progress).lessons[slug].challengeAttempts;
  expect(attempt.id).toMatch(UUID);
  expect(Object.keys(attempt.tests!).sort()).toEqual(module.challenge!.tests.map((t) => t.testId).sort());
  expect(Object.values(attempt.tests!).every((outcome) => outcome === "passed")).toBe(true);
});
