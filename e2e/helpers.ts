import AxeBuilder from "@axe-core/playwright";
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

export async function editor(page: Page) {
  const editorRoot = page.locator(".monaco-editor").first();
  await expect(editorRoot).toBeVisible();
  return editorRoot;
}

/** Replace the editor contents via the keyboard, like a learner would. */
export async function replaceCode(page: Page, code: string) {
  const root = await editor(page);
  await root.locator(".view-lines").click();
  // Monaco reads keystrokes from a hidden input; wait until it has focus.
  await expect(root.locator("textarea, .native-edit-context").first()).toBeFocused();
  // Monaco picks shortcuts from the user agent, and the emulated devices
  // (Windows desktop, Android) both use Ctrl, whatever the host OS.
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  // insertText avoids Monaco auto-indenting and auto-closing brackets.
  await page.keyboard.insertText(code);
}

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));

  expect(summary).toEqual([]);
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
