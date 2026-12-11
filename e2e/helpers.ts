import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { createLedger } from "../src/bounties/ledger-schema";
import { LEDGER_STORAGE_KEY } from "../src/bounties/ledger-storage";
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

export const THEMES = ["high-noon", "midnight"] as const;
export type Theme = (typeof THEMES)[number];

/** The four layout widths from the 7.1 kit (P1-31). */
export const WIDTHS = [360, 768, 1024, 1440] as const;

const THEME_KEY = "faultline-frontier:theme";
const PROGRESS_KEY = "faultline-frontier:progress:v1";

/** Save a theme choice before any page script runs. */
export async function seedTheme(page: Page, theme: Theme) {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [THEME_KEY, theme] as const
  );
}

/** Seed saved progress before any page script runs. */
export async function seedProgress(page: Page, progress: unknown) {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [PROGRESS_KEY, JSON.stringify(progress)] as const
  );
}

/** Fonts loaded and every image decoded, so a screenshot or measurement is stable. */
export async function waitForStableRender(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // A lazy image below the fold never starts loading, so decode() would wait
    // forever: load everything now, which also puts every card's art in a
    // full-page screenshot.
    await Promise.all(
      Array.from(document.images).map((image) => {
        if (image.loading === "lazy") image.loading = "eager";
        return image.complete ? Promise.resolve() : image.decode().catch(() => undefined);
      })
    );
  });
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

/**
 * The first lesson cleared and the second started, so trail, lesson and
 * Marshal's Log screens show partial state. Fixed timestamps keep it stable.
 */
export function partialProgress(first: string, second: string) {
  return {
    version: 1,
    lessons: {
      [first]: {
        lessonCompletedAt: "2026-12-01T12:00:00.000Z",
        simulationCompletedAt: "2026-12-01T12:10:00.000Z",
        quizAttempts: [{ score: 100, passed: true, completedAt: "2026-12-01T12:20:00.000Z" }],
        challengeAttempts: [],
      },
      [second]: {
        lessonCompletedAt: "2026-12-02T12:00:00.000Z",
        quizAttempts: [],
        challengeAttempts: [],
      },
    },
  };
}

/**
 * A fixed moment for screens that read the date (the Bounty Board picks a
 * bounty per local day; the Marshal's Log dates mastery). Midday UTC, so the
 * local date is the same from UTC-11 to UTC+11.
 */
export const FIXED_NOW = new Date("2027-03-10T12:00:00.000Z");

/**
 * Freeze the page clock and start an empty bounty history with a fixed
 * learner seed, so the board assigns the same bounty on every run.
 */
export async function pinBountyBoard(page: Page, learnerSeed = 7) {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.addInitScript(
    ([key, value]) => {
      // Only before the first visit: the board then keeps its own history.
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    [LEDGER_STORAGE_KEY, JSON.stringify(createLedger(learnerSeed))] as const
  );
}

/** The one Frontier Expedition (src/content/expeditions/catalog.ts). */
export const EXPEDITION_URL = "/expeditions/land-office";
