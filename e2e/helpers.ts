import { expect, type Page } from "@playwright/test";

import type { LearningModule } from "../src/content/registry";

export function lessonUrl(slug: string): string {
  return `/lessons/${encodeURIComponent(slug)}`;
}

/** Step through every simulation step until the player reports 100%. */
export async function completeSimulation(page: Page, module: LearningModule) {
  const steps = module.simulation!.steps.length;
  const next = page.getByRole("button", { name: "Next", exact: true });

  for (let step = 0; step < steps; step++) {
    await next.click();
  }

  await expect(page.getByText(`Step ${steps} of ${steps}`)).toBeVisible();
  await expect(next).toBeDisabled();
}

/** Answer every quiz question correctly using the content definition. */
export async function answerQuizCorrectly(page: Page, module: LearningModule) {
  for (const [index, question] of module.quiz!.questions.entries()) {
    const group = page.getByRole("group", {
      name: `${index + 1}. ${question.prompt}`,
    });

    switch (question.type) {
      case "true-false":
        await group
          .getByLabel(question.correctAnswer ? "True" : "False", { exact: true })
          .check();
        break;

      case "single-choice": {
        const option = question.options.find(
          (candidate) => candidate.id === question.correctAnswer
        )!;
        await group.getByLabel(option.text, { exact: true }).check();
        break;
      }

      case "multiple-choice":
        for (const option of question.options) {
          if (question.correctAnswers.includes(option.id)) {
            await group.getByLabel(option.text, { exact: true }).check();
          }
        }
        break;
    }
  }
}
